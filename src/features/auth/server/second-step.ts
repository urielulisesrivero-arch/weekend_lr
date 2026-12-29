"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { codeSchema } from "../domain/confirmation";
import { homePath, readNextPath, withNext } from "../domain/next-path";
import { checkAppCode, readApps } from "./app-code";
import { requireSecondStep } from "./session";

export type NewAppState = {
  message?: string;
  /** The image to scan, and the same key as text and as a link that opens the app. */
  app?: { qrCode: string; secret: string; link: string };
};

/** Starts adding the authenticator app of an admin. It works after its first code. */
export async function addApp(next: string | undefined): Promise<NewAppState> {
  await requireSecondStep(next);
  const supabase = await createClient();
  const { ready, pending } = await readApps(supabase, readNextPath(next));
  // They added it in another tab.
  if (ready) redirect(withNext("/second-step", readNextPath(next)));
  // The key of an app is shown only once, so the ones without finishing are useless.
  await Promise.all(pending.map(({ id }) => supabase.auth.mfa.unenroll({ factorId: id })));
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Weekend",
  });
  if (error) {
    console.error("Could not add an authenticator app", error.status, error.code);
    return { message: "No pudimos crear el código QR. Intenta de nuevo." };
  }
  const { qr_code: qrCode, secret, uri: link } = data.totp;
  return { app: { qrCode, secret, link } };
}

/** The second step to sign in, with the code of the app. */
export async function confirmSecondStep(
  next: string | undefined,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireSecondStep(next);
  const code = codeSchema.safeParse(readFields(formData, ["code"]).code);
  if (!code.success) return { errors: { code: z.flattenError(code.error).formErrors } };
  const message = await checkAppCode(await createClient(), code.data, readNextPath(next));
  if (message) return { message };
  redirect(readNextPath(next) ?? homePath("admin"));
}
