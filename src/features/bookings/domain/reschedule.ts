import type { BookingPayment } from "./booking";
import { pointsOn, type MovableBooking } from "./move";
import { reviewErrorMessage } from "./review";

/**
 * Why an admin cannot pass the booking to another day, as the database says it. Undefined when they
 * can: its day came, nobody confirmed it, and the customer did not choose to pay at the shop.
 */
export function whyNotReschedulable(
  {
    status,
    pay_at_shop,
    booking_date,
  }: Pick<BookingPayment, "status" | "pay_at_shop"> & { booking_date: string },
  today: string,
) {
  if (status !== "pending" || pay_at_shop) return "invalid_status_change";
  if (booking_date > today) return "day_to_come";
  return undefined;
}

/** What the admin reads before accepting the new day. */
export function describeReschedule(booking: MovableBooking, date: string) {
  return [
    `El turno queda confirmado y suma ${pointsOn(booking, date)} puntos. Le avisamos al cliente por correo.`,
    booking.birthday_year !== null &&
      "Conserva el precio con el descuento de cumpleaños, aunque ese día no sea uno de los del descuento.",
  ].filter((line) => line !== false);
}

const DAY_NOT_AVAILABLE = "Ese día ya no está disponible. Elige otro.";

const MESSAGES: Record<string, string> = {
  invalid_status_change:
    "Este turno ya no está pendiente, o se paga en el local. Míralo en Turnos.",
  day_to_come:
    "El día de este turno todavía no llegó. Si el cliente necesita otro, puede cambiarlo en “Mis turnos”.",
  same_day: "El turno ya es ese día. Elige otro.",
  day_closed: DAY_NOT_AVAILABLE,
  booking_in_the_past: DAY_NOT_AVAILABLE,
  booking_too_far: DAY_NOT_AVAILABLE,
};

/** Explains why the database refused the new day. */
export function rescheduleErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? reviewErrorMessage(error);
}
