"use server";

import { revalidatePath } from "next/cache";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { visitErrorMessage, visitSchema } from "../domain/visit";

// The database functions check that an admin is calling, and that the customer has no account.

export async function addVisit(
  customerId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = visitSchema.safeParse(
    readFields(formData, [
      "service_id",
      "price_cents",
      "birthday",
      "reward_id",
      "reward_points",
      "reward_percent",
    ]),
  );
  if (!parsed.success) return { message: "Elige el servicio." };
  const visit = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_visit", {
    p_customer_id: customerId,
    p_service_id: visit.service_id,
    p_price_cents: visit.price_cents,
    p_birthday: visit.birthday,
    p_reward_id: visit.reward_id,
    p_reward_points: visit.reward_points,
    p_reward_percent: visit.reward_percent,
  });
  // Also after an error, because the price or the points may have changed.
  revalidatePath(`/admin/users/${customerId}`);
  if (error) return { message: visitErrorMessage(error) };
  return { success: true, message: "Cargamos la visita. Sus puntos ya están al día." };
}

export async function removeVisit(
  customerId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { id } = readFields(formData, ["id"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_visit", { p_booking_id: id });
  revalidatePath(`/admin/users/${customerId}`);
  if (error) return { message: visitErrorMessage(error) };
  return { success: true, message: "Quitamos la visita y sus puntos." };
}
