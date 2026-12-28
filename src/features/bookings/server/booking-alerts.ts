import { emailConfig, sendEmails } from "@/shared/lib/email";
import { createClient } from "@/shared/lib/supabase/server";
import { createServiceClient } from "@/shared/lib/supabase/service";
import {
  ALERTS_PER_CUSTOMER,
  writeNewBookingEmail,
  type NewBooking,
} from "../domain/new-booking-email";

const DAY_IN_MS = 86_400_000;

/** Whether this admin gets an email with each new booking. */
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
 * Tells the admins who chose it that a customer booked. The booking is already saved, so this never
 * throws. It skips row-level security, because customers cannot read who the admins are.
 */
export async function alertAdmins(bookingId: string) {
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
        `customer_id, booking_date, paid_with_balance, services(name),
         customer:profiles!bookings_customer_id_fkey(full_name)`,
      )
      .eq("id", bookingId)
      .single()
      .overrideTypes<NewBooking & { customer_id: string }, { merge: false }>();
    if (error) throw error;
    const { count, error: failure } = await supabase
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("customer_id", booking.customer_id)
      .gte("created_at", new Date(Date.now() - DAY_IN_MS).toISOString());
    if (failure) throw failure;
    if ((count ?? 0) > ALERTS_PER_CUSTOMER) return;

    const email = writeNewBookingEmail(booking, config.siteUrl);
    await sendEmails(
      config,
      admins.data.map((admin) => ({ to: admin.email, ...email })),
    );
  } catch (cause) {
    console.error("Could not tell the admins about a booking", cause);
  }
}
