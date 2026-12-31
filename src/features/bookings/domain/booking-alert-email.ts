import { formatPesos } from "@/features/services/domain/price";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";
import { describeBooked, type BookedServices } from "./booking";

/**
 * After these bookings in one day, a customer sends no more alerts, and the same for the ones that
 * they move, and for the ones that they cancel. The emails share a daily limit with the codes of the
 * accounts, so nobody can use it up by booking many times.
 */
export const ALERTS_PER_CUSTOMER = 3;

export type BookingToAlert = BookedServices & {
  booking_date: string;
  price_cents: number;
  paid_with_balance: boolean;
  pay_at_shop: boolean;
  point_movements: { kind: string }[];
  customer: { full_name: string };
};

/** The email to the admins about a new booking. It never has the receipt, only where to see it. */
export function writeNewBookingEmail(booking: BookingToAlert, siteUrl: string) {
  const day = formatDay(booking.booking_date).toLowerCase();
  const text = [
    `${booking.customer.full_name} reservó un turno para el ${day} (${describeBooked(booking)}).`,
    howToConfirm(booking),
  ].join("\n\n");
  const list = `${siteUrl}/admin/bookings${booking.pay_at_shop ? "?view=upcoming" : ""}`;
  return { subject: `Turno nuevo: ${day}`, html: alertHtml(text, list) };
}

function howToConfirm({ price_cents, paid_with_balance, pay_at_shop }: BookingToAlert) {
  if (pay_at_shop) {
    return `Paga $${formatPesos(price_cents)} en el local. Cuando pague, márcalo como cobrado.`;
  }
  return paid_with_balance
    ? "Lo pagó con su plata a favor. Falta que lo confirmes."
    : "Revisa el comprobante para confirmarlo.";
}

/** What an admin knew about a booking that its customer cancelled. */
function describeCancelled(confirmed: boolean, { pay_at_shop }: BookingToAlert) {
  if (confirmed) return "Ya estaba confirmado, así que no lo esperes.";
  return pay_at_shop
    ? "Iba a pagar en el local, así que no lo esperes."
    : "Todavía estaba pendiente.";
}

/** The email to the admins when a customer cancels. */
export function writeCancelledBookingEmail(booking: BookingToAlert, siteUrl: string) {
  const day = formatDay(booking.booking_date).toLowerCase();
  const confirmed = booking.point_movements.some(({ kind }) => kind === "booking_earned");
  const text = [
    `${booking.customer.full_name} canceló su turno del ${day} (${describeBooked(booking)}).`,
    describeCancelled(confirmed, booking),
    ...(confirmed || booking.paid_with_balance ? ["El pago quedó a su favor."] : []),
  ].join("\n\n");
  return {
    subject: `Turno cancelado: ${day}`,
    html: alertHtml(text, `${siteUrl}/admin/bookings?view=history`),
  };
}

/** The email to the admins when a customer changes the day. */
export function writeMovedBookingEmail(booking: BookingToAlert, from: string, siteUrl: string) {
  const day = formatDay(booking.booking_date).toLowerCase();
  const confirmed = booking.point_movements.some(({ kind }) => kind === "booking_earned");
  const text = [
    `${booking.customer.full_name} cambió el día de su turno (${describeBooked(booking)}).`,
    `Antes: ${formatDay(from).toLowerCase()}. Ahora: ${day}.`,
    confirmed ? "Ya estaba confirmado, y sigue así." : howToConfirm(booking),
  ].join("\n\n");
  const inUpcoming = confirmed || booking.pay_at_shop;
  return {
    subject: `Turno cambiado: ${day}`,
    html: alertHtml(text, `${siteUrl}/admin/bookings${inUpcoming ? "?view=upcoming" : ""}`),
  };
}

/** The page of the emails to the admins who chose to get them. */
export function alertHtml(text: string, link: string) {
  return emailHtml(
    text,
    `<a href="${escapeHtml(link)}">Ver los turnos</a><br>Recibes este aviso porque lo activaste en tu perfil. Ahí puedes desactivarlo.`,
  );
}
