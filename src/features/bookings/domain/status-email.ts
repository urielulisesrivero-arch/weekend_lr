import { formatDay } from "@/features/schedule/domain/opening-day";
import { SHOP_ADDRESS } from "@/features/settings/domain/place";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";
import {
  describeBooked,
  isActive,
  isPaymentInFavor,
  type BookedServices,
  type BookingPayment,
} from "./booking";
import { whyNotMovable } from "./move";
import type { ReviewStatus } from "./review";

/** The changes that the customer gets an email about. */
export type NotifiedStatus = Exclude<ReviewStatus, "no_show">;

export const isNotified = (status: ReviewStatus): status is NotifiedStatus => status !== "no_show";

export type BookingToNotify = Omit<BookingPayment, "status"> &
  BookedServices & {
    booking_date: string;
    birthday_year: number | null;
    rejection_reason: string | null;
    customer: { full_name: string };
  };

const RESULTS: Record<NotifiedStatus, { subject: string; verb: string }> = {
  confirmed: { subject: "confirmado", verb: "Confirmamos" },
  rejected: { subject: "rechazado", verb: "Rechazamos" },
  cancelled: { subject: "cancelado", verb: "Cancelamos" },
};

/**
 * The email about one change. The status is the one of that change, because another admin may have
 * already changed the booking again.
 */
export function writeStatusEmail(
  booking: BookingToNotify,
  status: NotifiedStatus,
  siteUrl: string,
  today: string,
) {
  const { subject, verb } = RESULTS[status];
  const day = formatDay(booking.booking_date).toLowerCase();
  const [name = ""] = booking.customer.full_name.trim().split(/\s+/);
  const lines = [
    `Hola, ${name}:`,
    `${verb} tu turno del ${day} (${describeBooked(booking)}).`,
    ...(status === "rejected" && booking.rejection_reason
      ? [`Motivo: ${booking.rejection_reason}`]
      : []),
    ...(isPaymentInFavor({ ...booking, status })
      ? ["El pago quedó a tu favor. Puedes usarlo para reservar otro turno."]
      : []),
    // An admin can confirm a booking after its day.
    ...(isActive(status) && booking.booking_date >= today
      ? [`Te esperamos en ${SHOP_ADDRESS}. En "Mis turnos" puedes ver el horario de ese día.`]
      : []),
    ...(isActive(status) && booking.birthday_year !== null
      ? ["Tiene el descuento de cumpleaños: trae tu DNI físico."]
      : []),
  ];
  return {
    subject: `Tu turno del ${day} fue ${subject}`,
    html: statusHtml(lines, siteUrl),
  };
}

/** The email when an admin confirms a booking after its day came, and passes it to another one. */
export function writeRescheduledEmail(
  booking: BookingToNotify & { moves: number },
  from: string,
  siteUrl: string,
  today: string,
) {
  // Few days have the birthday discount, so with it the customer may have no other day to choose.
  const movable =
    booking.birthday_year === null && !whyNotMovable({ ...booking, status: "confirmed" }, today);
  const day = formatDay(booking.booking_date).toLowerCase();
  const [name = ""] = booking.customer.full_name.trim().split(/\s+/);
  const lines = [
    `Hola, ${name}:`,
    `Confirmamos tu turno (${describeBooked(booking)}) y lo pasamos a otro día. Antes: ${formatDay(from).toLowerCase()}. Ahora: ${day}.`,
    `No tienes que pagar de nuevo. Si ese día no te queda bien, ${
      movable
        ? 'puedes cambiarlo en "Mis turnos" hasta el día anterior, o escribirnos'
        : "escríbenos"
    } por WhatsApp desde nuestra página.`,
    `Te esperamos en ${SHOP_ADDRESS}. En "Mis turnos" puedes ver el horario de ese día.`,
    ...(booking.birthday_year !== null
      ? ["Tiene el descuento de cumpleaños: trae tu DNI físico."]
      : []),
  ];
  return { subject: `Tu turno pasó al ${day}`, html: statusHtml(lines, siteUrl) };
}

function statusHtml(lines: string[], siteUrl: string) {
  return emailHtml(
    lines.join("\n\n"),
    `<a href="${escapeHtml(`${siteUrl}/bookings`)}">Ver mis turnos</a><br>Te escribimos porque reservaste un turno en Weekend Clothing and Barber.`,
  );
}
