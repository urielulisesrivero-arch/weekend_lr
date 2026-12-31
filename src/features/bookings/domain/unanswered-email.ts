import { formatDay } from "@/features/schedule/domain/opening-day";
import { alertHtml } from "./booking-alert-email";
import { describeBooked, type BookedServices } from "./booking";

/** A booking whose day came and that nobody confirmed. */
export type UnansweredBooking = BookedServices & {
  booking_date: string;
  customer: { full_name: string };
};

/** How many bookings the email names. The panel has all of them. */
export const NAMED_BOOKINGS = 10;

/** The email of the morning to the admins. `total` counts also the ones that are not in the list. */
export function writeUnansweredEmail(
  bookings: UnansweredBooking[],
  total: number,
  siteUrl: string,
  today: string,
) {
  const named = bookings.slice(0, NAMED_BOOKINGS);
  const rest = total - named.length;
  const text = [
    total === 1
      ? "Llegó el día de este turno y nadie lo confirmó:"
      : `Llegó el día de estos ${total} turnos y nadie los confirmó:`,
    named
      .map((booking) => {
        const day = formatDay(booking.booking_date).toLowerCase();
        const when = booking.booking_date === today ? "hoy" : `el ${day}, que ya pasó`;
        return `${booking.customer.full_name} (${describeBooked(booking)}): ${when}.`;
      })
      .concat(rest > 0 ? [`Y ${rest} más.`] : [])
      .join("\n"),
    "Si recibiste el pago, confírmalo. Si el cliente ya no puede venir ese día, pásalo a otro. Si no lo recibiste, recházalo.",
  ].join("\n\n");
  return {
    subject: total === 1 ? "Falta confirmar 1 turno" : `Falta confirmar ${total} turnos`,
    html: alertHtml(text, `${siteUrl}/admin/bookings`),
  };
}
