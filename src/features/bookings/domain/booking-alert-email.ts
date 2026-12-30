import { formatDay } from "@/features/schedule/domain/opening-day";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";

/**
 * After these bookings in one day, a customer sends no more alerts, and the same for the ones that
 * they cancel. The emails share a daily limit with the codes of the accounts, so nobody can use it
 * up by booking many times.
 */
export const ALERTS_PER_CUSTOMER = 3;

export type BookingToAlert = {
  booking_date: string;
  paid_with_balance: boolean;
  point_movements: { kind: string }[];
  services: { name: string };
  customer: { full_name: string };
};

/** The email to the admins about a new booking. It never has the receipt, only where to see it. */
export function writeNewBookingEmail(booking: BookingToAlert, siteUrl: string) {
  const day = formatDay(booking.booking_date).toLowerCase();
  const text = [
    `${booking.customer.full_name} reservó un turno para el ${day} (${booking.services.name}).`,
    booking.paid_with_balance
      ? "Lo pagó con su plata a favor. Falta que lo confirmes."
      : "Revisa el comprobante para confirmarlo.",
  ].join("\n\n");
  return { subject: `Turno nuevo: ${day}`, html: alertHtml(text, `${siteUrl}/admin/bookings`) };
}

/** The email to the admins when a customer cancels. */
export function writeCancelledBookingEmail(booking: BookingToAlert, siteUrl: string) {
  const day = formatDay(booking.booking_date).toLowerCase();
  const confirmed = booking.point_movements.some(({ kind }) => kind === "booking_earned");
  const text = [
    `${booking.customer.full_name} canceló su turno del ${day} (${booking.services.name}).`,
    confirmed ? "Ya estaba confirmado, así que no lo esperes." : "Todavía estaba pendiente.",
    ...(confirmed || booking.paid_with_balance ? ["El pago quedó a su favor."] : []),
  ].join("\n\n");
  return {
    subject: `Turno cancelado: ${day}`,
    html: alertHtml(text, `${siteUrl}/admin/bookings?view=history`),
  };
}

function alertHtml(text: string, link: string) {
  return emailHtml(
    text,
    `<a href="${escapeHtml(link)}">Ver los turnos</a><br>Recibes este aviso porque lo activaste en tu perfil. Ahí puedes desactivarlo.`,
  );
}
