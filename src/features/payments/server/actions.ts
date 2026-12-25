"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { noteSchema } from "../domain/balance";

/** The database checks that the person is an admin. */
export async function addBalanceNote(
  customerId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["kind", "amount", "note"]);
  const parsed = noteSchema.safeParse(values);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_balance_note", {
    p_customer_id: customerId,
    p_amount_cents: parsed.data.amount_cents,
    p_note: parsed.data.note,
  });
  if (error) return { message: "No pudimos guardar la nota. Intenta de nuevo.", values };
  revalidatePath(`/admin/users/${customerId}`);
  return { success: true, message: "Guardamos la nota." };
}
