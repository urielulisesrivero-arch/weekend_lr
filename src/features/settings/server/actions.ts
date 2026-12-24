"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { settingsSchema } from "../domain/settings";

// Row-level security lets only admins change the settings.

export async function saveSettings(_previous: FormState, formData: FormData): Promise<FormState> {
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_settings")
    .update(parsed.data)
    .eq("id", true)
    .select("id");
  if (error || data.length === 0) {
    return { message: "No pudimos guardar los cambios. Intenta de nuevo.", values };
  }
  revalidatePath("/", "layout");
  return { success: true, message: "Guardamos los cambios." };
}
