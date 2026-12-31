import { formatDay } from "@/features/schedule/domain/opening-day";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";
import { describeBooked, isUnpaid, type BookedServices, type BookingStatus } from "./booking";
import { whyNotMovable } from "./move";

/** An active booking of a day when the shop is closed, or is about to be. */
export type ClosedDayBooking = BookedServices & {
  id: string;
  booking_date: string;
  status: Extract<BookingStatus, "pending" | "confirmed">;
  paid_with_balance: boolean;
  pay_at_shop: boolean;
  /** How many times the customer changed its day. */
  moves: number;
  customer: { full_name: string; phone: string | null; email: string };
};

const list = new Intl.ListFormat("es");
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** What the admin reads before closing days that already have bookings. */
export function closingWarning(bookings: ClosedDayBooking[]) {
  const confirmed = bookings.filter(({ status }) => status === "confirmed").length;
  const pending = bookings.length - confirmed;
  const kinds = [
    ...(confirmed > 0 ? [plural(confirmed, "confirmado")] : []),
    ...(pending > 0 ? [plural(pending, "pendiente")] : []),
  ].join(" y ");
  const days = new Set(bookings.map(({ booking_date }) => formatDay(booking_date).toLowerCase()));
  const stay = bookings.length === 1 ? "quedaría" : "quedarían";
  return `Hay ${plural(bookings.length, "turno")} (${kinds}) que ${stay} en un día cerrado: ${list.format(days)}. Los turnos no se cancelan solos. Si continúas, avisamos por correo a quienes reservaron.`;
}

/** Names the bookings that the admin saw, so new ones have to be accepted too. */
export function closingToken(bookings: ClosedDayBooking[]) {
  return bookings
    .map(({ id }) => id)
    .sort()
    .join();
}

/** Already written in the WhatsApp chat with the customer. */
export function closedDayMessage(booking: ClosedDayBooking) {
  return `Hola, te escribimos de Weekend. El ${formatDay(booking.booking_date).toLowerCase()} vamos a estar cerrados y tienes un turno (${describeBooked(booking)}). ¿Qué otro día te queda bien?`;
}

function whatToDo(booking: ClosedDayBooking, today: string) {
  const { status, paid_with_balance, booking_date } = booking;
  const write = whyNotMovable(booking, today)
    ? "Escríbenos por WhatsApp desde nuestra página y buscamos otro día."
    : 'Puedes pasarlo a otro día en "Mis turnos", sin cancelarlo ni pagar de nuevo. Escríbenos por WhatsApp desde nuestra página si necesitas ayuda.';
  // Customers can cancel until the day before.
  if (booking_date <= today) return [write];
  if (isUnpaid(booking)) return [write, 'Si prefieres, cancélalo en "Mis turnos".'];
  return [
    write,
    status === "confirmed" || paid_with_balance
      ? 'Si prefieres, cancélalo en "Mis turnos": el pago queda a tu favor para reservar otro turno.'
      : "Todavía no confirmamos tu pago, así que no canceles el turno antes de hablar con nosotros: si lo cancelas, el pago no queda a favor.",
  ];
}

/** The email to a customer whose day was closed. */
export function writeClosedDayEmail(booking: ClosedDayBooking, siteUrl: string, today: string) {
  const day = formatDay(booking.booking_date).toLowerCase();
  const [name = ""] = booking.customer.full_name.trim().split(/\s+/);
  return {
    subject: `El ${day} vamos a estar cerrados`,
    html: emailHtml(
      [
        `Hola, ${name}:`,
        `El ${day} vamos a estar cerrados, así que no podremos atender tu turno (${describeBooked(booking)}).`,
        ...whatToDo(booking, today),
      ].join("\n\n"),
      `<a href="${escapeHtml(`${siteUrl}/bookings`)}">Ver mis turnos</a><br>Te escribimos porque reservaste un turno en Weekend Clothing and Barber.`,
    ),
  };
}
