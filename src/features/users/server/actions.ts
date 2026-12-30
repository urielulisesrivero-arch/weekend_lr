"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { birthDateSchema } from "../domain/birth-date";
import { contactSchema } from "../domain/contact";
import { customerSchema } from "../domain/customer";
import { eraseErrorMessage } from "../domain/erase";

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

export async function setUserActive(_previous: FormState, formData: FormData): Promise<FormState> {
  const { id, name, active } = readFields(formData, ["id", "name", "active"]);
  const activate = active === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_user_active", { p_user_id: id, p_active: activate });
  // Also after an error, because another admin may have changed the account.
  revalidatePath("/admin/users");
  if (error) {
    return {
      message: `No pudimos ${activate ? "reactivar" : "dar de baja"} a ${name}. Intenta de nuevo.`,
    };
  }
  return { success: true, message: `${activate ? "Reactivamos" : "Dimos de baja"} a ${name}.` };
}

/** Adds a customer without an account and opens their page, or changes the one with this id. */
export async function saveCustomer(
  id: string | null,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["fullName", "phone", "birthDate"]);
  const parsed = customerSchema.safeParse(values);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_customer", {
    p_id: id,
    p_full_name: parsed.data.fullName,
    p_phone: parsed.data.phone,
    p_birth_date: parsed.data.birthDate,
  });
  if (error) return { message: "No pudimos guardar los datos. Intenta de nuevo.", values };
  revalidatePath("/admin/users");
  if (!id) redirect(`/admin/users/${data}?added`);
  return { success: true, message: "Guardamos los datos.", values };
}

/** There is no page for the customer afterwards, so it goes back to the list. */
export async function eraseCustomer(userId: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("erase_customer", { p_user_id: userId });
  if (error) return { message: eraseErrorMessage(error) };
  revalidatePath("/admin/users");
  redirect("/admin/users?erased");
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
