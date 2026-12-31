"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { collectErrorMessage } from "@/features/payments/domain/balance";
import { createClient } from "@/shared/lib/supabase/server";
import { bookingErrorMessage, bookingSchema } from "../domain/booking";
import { cancelErrorMessage } from "../domain/cancel";
import { moveErrorMessage } from "../domain/move";
import { rescheduleErrorMessage } from "../domain/reschedule";
import { parseRejectionReason } from "../domain/rejection";
import { REVIEW_ACTIONS, reviewErrorMessage, type ReviewStatus } from "../domain/review";
import { isNotified } from "../domain/status-email";
import { alertAdmins } from "./booking-alerts";
import { EMAIL_SENT, notifyCustomer } from "./notify";

/** The database checks the person, the day, the service, the price, the discount, and the payment. */
export async function createBooking(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = bookingSchema.safeParse({
    ...readFields(formData, [
      "service_id",
      "date",
      "receipt_path",
      "price_cents",
      "discount",
      "balance_cents",
      "pay_at_shop",
    ]),
    companion_service_ids: formData.getAll("companion_service_id"),
  });
  if (!parsed.success) return { message: parsed.error.issues[0]?.message };

  const {
    service_id,
    companion_service_ids,
    date,
    receipt_path,
    price_cents,
    discount,
    balance_cents,
    pay_at_shop,
  } = parsed.data;
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_booking", {
    p_service_id: service_id,
    p_date: date,
    p_receipt_path: balance_cents === null && !pay_at_shop ? receipt_path : null,
    p_price_cents: price_cents,
    p_redemption_code: discount.code,
    p_birthday: discount.birthday,
    p_balance_cents: balance_cents,
    p_pay_at_shop: pay_at_shop,
    p_companion_service_ids: companion_service_ids,
  });
  if (error) {
    // Reloads the services, days, discounts, and balance, because one of them may have just changed.
    revalidatePath("/bookings/new");
    return { message: bookingErrorMessage(error) };
  }
  // The customer does not wait for these emails.
  after(() => alertAdmins(id as string, "booked"));
  revalidatePath("/bookings");
  redirect("/bookings?reserved=true");
}

/** The database checks that the person is an admin, and adjusts the points. */
export async function reviewBooking(_previous: FormState, formData: FormData): Promise<FormState> {
  const { id, status, ...fields } = readFields(formData, [
    "id",
    "status",
    "reason",
    "other_reason",
  ]);
  const reason = status === "rejected" ? parseRejectionReason(fields) : undefined;
  if (reason?.error) return { message: reason.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_booking_status", {
    p_booking_id: id,
    p_status: status,
    p_rejection_reason: reason?.data ?? null,
  });
  // Also after an error, because another admin may have changed the booking.
  revalidatePath("/admin/bookings");
  if (error) return { message: reviewErrorMessage(error) };
  // The database accepted it, so it is one of them.
  const changed = status as ReviewStatus;
  const notice = isNotified(changed) ? await notifyCustomer(id, changed) : "";
  return { success: true, message: REVIEW_ACTIONS[changed].done + notice };
}

export async function cancelBooking(_previous: FormState, formData: FormData): Promise<FormState> {
  const { id } = readFields(formData, ["id"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_booking", { p_booking_id: id });
  // Also after an error, because an admin may have changed the booking.
  revalidatePath("/bookings");
  if (error) return { message: cancelErrorMessage(error) };
  // The customer does not wait for these emails.
  after(() => alertAdmins(id, "cancelled"));
  return { success: true, message: "Cancelamos tu turno." };
}

/** The database checks the person, the new day, and how many times it changed. */
export async function moveBooking(_previous: FormState, formData: FormData): Promise<FormState> {
  const { id, date } = readFields(formData, ["id", "date"]);
  const supabase = await createClient();
  const { data: from, error } = await supabase.rpc("move_booking", {
    p_booking_id: id,
    p_date: date || null,
  });
  if (error) {
    // Reloads the days and the booking, because one of them may have just changed.
    revalidatePath(`/bookings/${id}/day`);
    return { message: moveErrorMessage(error) };
  }
  // The customer does not wait for these emails.
  after(() => alertAdmins(id, "moved", from as string));
  revalidatePath("/bookings");
  redirect("/bookings?moved=true");
}

/** The database checks that the person is an admin, that the day of the booking came, and the new one. */
export async function rescheduleBooking(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { id, date } = readFields(formData, ["id", "date"]);
  const supabase = await createClient();
  const { data: from, error } = await supabase.rpc("reschedule_booking", {
    p_booking_id: id,
    p_date: date || null,
  });
  if (error) {
    // Reloads the days and the booking, because one of them may have just changed.
    revalidatePath(`/admin/bookings/${id}/day`);
    return { message: rescheduleErrorMessage(error) };
  }
  const sent = (await notifyCustomer(id, "confirmed", from as string)) === EMAIL_SENT;
  revalidatePath("/admin/bookings");
  redirect(`/admin/bookings?${sent ? "moved" : "moved_unsent"}=true`);
}

/** Records that the customer paid at the shop what their balance did not cover. */
export async function collectDifference(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const { id, amount_cents } = readFields(formData, ["id", "amount_cents"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("collect_booking_difference", {
    p_booking_id: id,
    p_amount_cents: Number(amount_cents),
  });
  // Also after an error, because another admin may have recorded it.
  revalidatePath("/admin/bookings");
  if (error) return { message: collectErrorMessage(error) };
  return { success: true, message: "Registramos el cobro." };
}

/** The database checks that the person is an admin. */
export async function setBookingAlerts(enabled: boolean): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_booking_alerts", { p_enabled: enabled });
  if (error) return { message: "No pudimos guardar el cambio. Intenta de nuevo." };
  revalidatePath("/profile");
  return { success: true };
}
