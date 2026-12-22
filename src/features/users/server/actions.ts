"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { contactSchema } from "../domain/contact";

// The database functions check who is calling and what they may change.

export async function updateContact(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = readFields(formData, ["fullName", "phone"]);
  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_own_contact", {
    p_full_name: parsed.data.fullName,
    p_phone: parsed.data.phone,
  });
  if (error) return { message: "No pudimos guardar los cambios. Intenta de nuevo.", values };
  revalidatePath("/profile");
  return { success: true, message: "Guardamos tus datos.", values: parsed.data };
}

export async function setUserActive(userId: string, active: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_user_active", {
    p_user_id: userId,
    p_active: active,
  });
  if (error) throw new Error("Could not change the account status", { cause: error });
  revalidatePath("/admin/users");
}
