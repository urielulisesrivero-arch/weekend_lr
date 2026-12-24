"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { birthDateSchema } from "../domain/birth-date";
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

export async function setBirthDate(
  userId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["birthDate"]);
  const parsed = birthDateSchema.safeParse(values.birthDate);
  if (!parsed.success) {
    return { errors: { birthDate: z.flattenError(parsed.error).formErrors }, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_birth_date", {
    p_user_id: userId,
    p_birth_date: parsed.data,
  });
  if (error) return { message: "No pudimos guardar la fecha. Intenta de nuevo.", values };
  revalidatePath("/admin/users");
  return { success: true, message: "Guardamos la fecha.", values };
}
