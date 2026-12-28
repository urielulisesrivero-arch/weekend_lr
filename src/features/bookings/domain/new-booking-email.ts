import { formatDay } from "@/features/schedule/domain/opening-day";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";

/**
 * After these bookings in one day, a customer sends no more alerts. The emails share a daily limit
 * with the codes of the accounts, so nobody can use it up by booking many times.
 */
export const ALERTS_PER_CUSTOMER = 3;

export type NewBooking = {
  booking_date: string;
  paid_with_balance: boolean;
  services: { name: string };
  customer: { full_name: string };
};

/** The email to the admins about a new booking. It never has the receipt, only where to see it. */
export function writeNewBookingEmail(booking: NewBooking, siteUrl: string) {
  const day = formatDay(booking.booking_date).toLowerCase();
  const text = [
    `${booking.customer.full_name} reservó un turno para el ${day} (${booking.services.name}).`,
    booking.paid_with_balance
      ? "Lo pagó con su plata a favor. Falta que lo confirmes."
      : "Revisa el comprobante para confirmarlo.",
  ].join("\n\n");
  return {
    subject: `Turno nuevo: ${day}`,
    html: emailHtml(
      text,
      `<a href="${escapeHtml(`${siteUrl}/admin/bookings`)}">Ver los turnos</a><br>Recibes este aviso porque lo activaste en tu perfil. Ahí puedes desactivarlo.`,
    ),
  };
}
