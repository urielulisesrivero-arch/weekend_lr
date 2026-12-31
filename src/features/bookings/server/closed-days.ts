import { shopToday } from "@/features/schedule/domain/closed-date";
import { emailConfig, sendEmails } from "@/shared/lib/email";
import { createClient } from "@/shared/lib/supabase/server";
import { writeClosedDayEmail, type ClosedDayBooking } from "../domain/closed-days";

/** The bookings of these dates that are still active, soonest first. Only for admins. */
export async function listActiveBookings(dates: string[]) {
  if (dates.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      `id, booking_date, status, paid_with_balance, pay_at_shop, moves, services(name), booking_companions(services(name)),
       customer:profiles!bookings_customer_id_fkey(full_name, phone, email)`,
    )
    .in("booking_date", dates)
    .in("status", ["pending", "confirmed"])
    .order("booking_date")
    .order("created_at")
    .order("position", { referencedTable: "booking_companions" })
    .overrideTypes<
      (Omit<ClosedDayBooking, "customer"> & { customer: ClosedDayBooking["customer"] | null })[],
      { merge: false }
    >();
  if (error) throw new Error("Could not load the bookings of some days", { cause: error });
  // Without a customer when their data was deleted. Without an email it is a visit: they already came.
  return data.filter((booking): booking is ClosedDayBooking => Boolean(booking.customer?.email));
}

/**
 * Tells the customers by email that their day was closed. The day is already closed, so this never
 * throws. Returns what to add for the admin.
 */
export async function notifyClosedDays(dates: string[]): Promise<string> {
  const unsure = " No pudimos comprobar que les llegó el correo a todos: avísales por WhatsApp.";
  try {
    // Read again, because someone may have booked just before the change.
    const bookings = await listActiveBookings(dates);
    if (bookings.length === 0) return "";
    const config = emailConfig(process.env.EMAIL_FROM_BOOKINGS || process.env.EMAIL_FROM);
    if (!config) return " Avísales a los clientes por WhatsApp.";
    const today = shopToday();
    const results = await sendEmails(
      config,
      bookings.map((booking) => ({
        to: booking.customer.email,
        ...writeClosedDayEmail(booking, config.siteUrl, today),
      })),
    );
    return results.every((result) => result === "sent") ? " Les avisamos por correo." : unsure;
  } catch (cause) {
    console.error("Could not write to the customers of a closed day", cause);
    return unsure;
  }
}
