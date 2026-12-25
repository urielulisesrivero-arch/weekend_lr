"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/server/session";
import { emailConfig, type EmailConfig } from "@/shared/lib/email";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { describeDelivery, messageSchema, writeEmail } from "../domain/message";
import { deliver } from "./deliver";
import { countNewsRecipients, listNewsMessages } from "./messages";

const NOT_READY = "El envío de correos todavía no está configurado.";
const NOT_SENT = "No pudimos enviar el mensaje. Intenta de nuevo.";

export type ComposeState = FormState & {
  preview?: { id: string; recipients: number; subject: string; text: string };
};

/** Sends to the people who are missing, and says how it went. */
async function sendMessage(config: EmailConfig, id: string): Promise<FormState> {
  const supabase = await createClient();
  const { data: message, error } = await supabase
    .from("news_messages")
    .select("subject, body")
    .eq("id", id)
    .single();
  if (error) return { message: NOT_SENT };
  let finished = false;
  try {
    finished = await deliver(supabase, config, message, () =>
      supabase.rpc("claim_news_batch", { p_message_id: id }),
    );
  } catch (cause) {
    console.error(cause);
  }
  revalidatePath("/admin/news");
  const status = (await listNewsMessages()).find((item) => item.id === id);
  if (!status) return { message: NOT_SENT };
  return { success: finished && !status.unconfirmed, message: describeDelivery(status) };
}

/** The same form asks for the preview, goes back to the text, and sends. */
export async function composeNews(
  _previous: ComposeState,
  formData: FormData,
): Promise<ComposeState> {
  await requireAdmin();
  const { intent, id, ...values } = readFields(formData, ["intent", "id", "subject", "body"]);
  if (intent === "edit") return { values };
  const parsed = messageSchema.safeParse(values);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  if (intent !== "send") {
    const { subject, text } = writeEmail(parsed.data, "Ana", "(enlace personal de cada cliente)");
    const recipients = await countNewsRecipients();
    return { values: parsed.data, preview: { id: randomUUID(), recipients, subject, text } };
  }

  const config = emailConfig();
  if (!config) return { message: NOT_READY, values };
  const supabase = await createClient();
  const { error } = await supabase.from("news_messages").insert({ id, ...parsed.data });
  // A repeated id is the same form sent twice. Only the people who are missing get it.
  if (error && error.code !== "23505") return { message: NOT_SENT, values };
  return sendMessage(config, id);
}

export async function continueNews(id: string): Promise<FormState> {
  await requireAdmin();
  const config = emailConfig();
  return config ? sendMessage(config, id) : { message: NOT_READY };
}
