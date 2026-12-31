import { shopToday } from "@/features/schedule/domain/closed-date";
import { emailConfig, sendEmails } from "@/shared/lib/email";
import { createClient } from "@/shared/lib/supabase/server";
import {
  writeRescheduledEmail,
  writeStatusEmail,
  type BookingToNotify,
  type NotifiedStatus,
} from "../domain/status-email";
import { withPayment, type BookingRow, type CustomerBooking } from "./list-bookings";

type Row = BookingRow<CustomerBooking> &
  Omit<BookingToNotify, "was_confirmed"> & {
    moves: number;
    customer: { full_name: string; email: string | null };
  };

/** What `notifyCustomer` returns when the email went out. */
export const EMAIL_SENT = " Le avisamos por correo.";

/**
 * Tells the customer by email that an admin changed their booking. Call it only after the change:
 * the database allows each one once, so nobody gets the same email twice. The change is already
 * saved, so this never throws. Returns what to add for the admin.
 */
export async function notifyCustomer(
  id: string,
  status: NotifiedStatus,
  /** The day that it had, when an admin passed it to another one. */
  from?: string,
): Promise<string> {
  // Whoever unsubscribes from the sender of the news still has to get these.
  const config = emailConfig(process.env.EMAIL_FROM_BOOKINGS || process.env.EMAIL_FROM);
  if (!config) return "";
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bookings")
      .select(
        `booking_date, status, birthday_year, moves, paid_with_balance, pay_at_shop, rejection_reason, services(name), booking_companions(services(name)),
         point_movements(kind), customer:profiles!bookings_customer_id_fkey(full_name, email)`,
      )
      .eq("id", id)
      .order("position", { referencedTable: "booking_companions" })
      .single()
      .overrideTypes<Row, { merge: false }>();
    if (error) throw error;
    // The customer has just paid in person.
    if (status === "confirmed" && data.pay_at_shop) return "";
    const to = data.customer.email;
    if (to === null) return " No tiene correo: avísale tú.";
    const email = from
      ? writeRescheduledEmail(withPayment(data), from, config.siteUrl, shopToday())
      : writeStatusEmail(withPayment(data), status, config.siteUrl, shopToday());
    const [result] = await sendEmails(config, [{ to, ...email }]);
    if (result === "sent") return EMAIL_SENT;
  } catch (cause) {
    console.error("Could not write to the customer", cause);
  }
  return " No pudimos comprobar que le llegó el correo: avísale por WhatsApp.";
}
