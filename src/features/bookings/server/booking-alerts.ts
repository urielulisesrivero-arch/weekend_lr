import { emailConfig, sendEmails } from "@/shared/lib/email";
import { createClient } from "@/shared/lib/supabase/server";
import { createServiceClient } from "@/shared/lib/supabase/service";
import {
  ALERTS_PER_CUSTOMER,
  writeCancelledBookingEmail,
  writeNewBookingEmail,
  type BookingToAlert,
} from "../domain/booking-alert-email";

const DAY_IN_MS = 86_400_000;

/** Whether this admin gets an email when a customer books or cancels. */
export async function getBookingAlerts(adminId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("booking_alerts")
    .eq("id", adminId)
    .single<{ booking_alerts: boolean }>();
  if (error) throw new Error("Could not load the booking alerts", { cause: error });
  return data.booking_alerts;
}

/**
 * Tells the admins who chose it that a customer booked or cancelled. The change is already saved, so
 * this never throws. It skips row-level security, because customers cannot read who the admins are.
 */
export async function alertAdmins(bookingId: string, change: "booked" | "cancelled") {
  const config = emailConfig(process.env.EMAIL_FROM_BOOKINGS || process.env.EMAIL_FROM);
  const supabase = createServiceClient();
  if (!config || !supabase) return;
  try {
    const admins = await supabase
      .from("profiles")
      .select("email")
      .eq("role", "admin")
      .eq("active", true)
      .eq("booking_alerts", true)
      .overrideTypes<{ email: string }[], { merge: false }>();
    if (admins.error) throw admins.error;
    if (admins.data.length === 0) return;

    const { data: booking, error } = await supabase
      .from("bookings")
      .select(
        `customer_id, booking_date, price_cents, paid_with_balance, pay_at_shop, services(name), booking_companions(services(name)), point_movements(kind),
         customer:profiles!bookings_customer_id_fkey(full_name)`,
      )
      .eq("id", bookingId)
      .order("position", { referencedTable: "booking_companions" })
      .single()
      .overrideTypes<BookingToAlert & { customer_id: string }, { merge: false }>();
    if (error) throw error;
    const yesterday = new Date(Date.now() - DAY_IN_MS).toISOString();
    const own = supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", booking.customer_id);
    const { count, error: failure } = await (change === "booked"
      ? own.gte("created_at", yesterday)
      : // The ones that an admin cancelled do not count.
        own
          .eq("status", "cancelled")
          .eq("reviewed_by", booking.customer_id)
          .gte("reviewed_at", yesterday));
    if (failure) throw failure;
    if ((count ?? 0) > ALERTS_PER_CUSTOMER) return;

    const write = change === "booked" ? writeNewBookingEmail : writeCancelledBookingEmail;
    const email = write(booking, config.siteUrl);
    await sendEmails(
      config,
      admins.data.map((admin) => ({ to: admin.email, ...email })),
    );
  } catch (cause) {
    console.error("Could not tell the admins about a booking", cause);
  }
}
