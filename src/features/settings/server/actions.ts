"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/server/session";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { describeChange, listChanges } from "../domain/changes";
import { settingsSchema } from "../domain/settings";
import { notifySettingsChanges } from "./changes";
import { getSettings } from "./settings";

export type SettingsState = FormState & {
  /** What is going to change, so the admin accepts it first. */
  confirm?: { changes: string[]; token: string };
};

// Row-level security lets only admins change the settings, and the database keeps the history.

export async function saveSettings(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const admin = await requireAdmin();
  const values = readFields(formData, [
    "transfer_alias",
    "cvu",
    "account_holder",
    "mercado_pago_url",
    "whatsapp",
  ]);
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const retry = { message: "No pudimos guardar los cambios. Intenta de nuevo.", values };
  let changes;
  try {
    changes = listChanges(await getSettings(), parsed.data);
  } catch (cause) {
    console.error("Could not compare the settings", cause);
    return retry;
  }
  if (changes.length === 0) return { success: true, message: "No hay cambios para guardar." };
  // It has the old values too, so a change that someone else made meanwhile is asked again.
  const token = JSON.stringify(changes);
  if (readFields(formData, ["accepted"]).accepted !== token) {
    return { confirm: { changes: changes.map(describeChange), token }, values };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_settings")
    .update(Object.fromEntries(changes.map(({ field, new_value }) => [field, new_value])))
    .match(Object.fromEntries(changes.map(({ field, old_value }) => [field, old_value])))
    .select("id");
  if (error || data.length === 0) return retry;
  const notice = await notifySettingsChanges(admin.full_name, changes);
  revalidatePath("/", "layout");
  return { success: true, message: `Guardamos los cambios.${notice}` };
}
