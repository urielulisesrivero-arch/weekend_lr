import type { SupabaseClient } from "@supabase/supabase-js";
import { emailConfig, sendEmails } from "@/shared/lib/email";
import { createClient } from "@/shared/lib/supabase/server";
import { createServiceClient } from "@/shared/lib/supabase/service";
import {
  ALERTS_PER_CUSTOMER,
  writeCancelledBookingEmail,
  writeMovedBookingEmail,
  writeNewBookingEmail,
  type BookingToAlert,
} from "../domain/booking-alert-email";

const DAY_IN_MS = 86_400_000;

/** Whether this admin gets an email when a customer books, changes the day, or cancels. */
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

/** The addresses of the admins who chose the alerts. Only the secret key can read them all. */
export async function listAlertedAdmins(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("profiles")
    .select("email")
    .eq("role", "admin")
    .eq("active", true)
    .eq("booking_alerts", true)
    .overrideTypes<{ email: string }[], { merge: false }>();
  if (error) throw new Error("Could not load the admins with alerts", { cause: error });
  return data.map(({ email }) => email);
}

/**
 * Tells the admins who chose it that a customer booked, changed the day, or cancelled. The change is
 * already saved, so this never throws. It skips row-level security, because customers cannot read
 * who the admins are.
 */
export async function alertAdmins(
  bookingId: string,
  change: "booked" | "moved" | "cancelled",
  /** The day before the change. */
  from = "",
) {
  const config = emailConfig(process.env.EMAIL_FROM_BOOKINGS || process.env.EMAIL_FROM);
  const supabase = createServiceClient();
  if (!config || !supabase) return;
  try {
    const admins = await listAlertedAdmins(supabase);
    if (admins.length === 0) return;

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
    const own = supabase.from("bookings").select("moves").eq("customer_id", booking.customer_id);
    const recent = {
      booked: () => own.gte("created_at", yesterday),
      moved: () => own.gte("moved_at", yesterday),
      // The ones that an admin cancelled do not count.
      cancelled: () =>
        own
          .eq("status", "cancelled")
          .eq("reviewed_by", booking.customer_id)
          .gte("reviewed_at", yesterday),
    };
    const { data: rows, error: failure } = await recent[change]().overrideTypes<
      { moves: number }[],
      { merge: false }
    >();
    if (failure) throw failure;
    // A booking can move more than once in a day. Its earlier changes count too, because only the
    // time of the last one is kept.
    const count =
      change === "moved" ? rows.reduce((sum, { moves }) => sum + moves, 0) : rows.length;
    if (count > ALERTS_PER_CUSTOMER) return;

    const email = {
      booked: () => writeNewBookingEmail(booking, config.siteUrl),
      moved: () => writeMovedBookingEmail(booking, from, config.siteUrl),
      cancelled: () => writeCancelledBookingEmail(booking, config.siteUrl),
    }[change]();
    await sendEmails(
      config,
      admins.map((to) => ({ to, ...email })),
    );
  } catch (cause) {
    console.error("Could not tell the admins about a booking", cause);
  }
}
