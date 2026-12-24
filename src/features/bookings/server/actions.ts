"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { bookingErrorMessage, bookingSchema } from "../domain/booking";

/** The database checks the person, the day, the service, the price, the code, and the receipt. */
export async function createBooking(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = bookingSchema.safeParse(
    readFields(formData, [
      "service_id",
      "date",
      "receipt_path",
      "price_cents",
      "redemption_code",
    ]),
  );
  if (!parsed.success) return { message: parsed.error.issues[0]?.message };

  const { service_id, date, receipt_path, price_cents, redemption_code } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_booking", {
    p_service_id: service_id,
    p_date: date,
    p_receipt_path: receipt_path,
    p_price_cents: price_cents,
    p_redemption_code: redemption_code,
  });
  if (error) {
    // Reloads the services, days, and codes, because one of them may have just changed.
    revalidatePath("/bookings/new");
    return { message: bookingErrorMessage(error) };
  }
  revalidatePath("/bookings");
  redirect("/bookings?reserved=true");
}
