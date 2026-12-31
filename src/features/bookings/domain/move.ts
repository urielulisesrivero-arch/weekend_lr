import { givesDoublePoints } from "@/features/points/domain/reward";
import { isActive, type BookingStatus } from "./booking";

/** How many times a customer can change the day of a booking. `move_booking` has the same number. */
export const MAX_MOVES = 3;

export type MovableBooking = {
  status: BookingStatus;
  booking_date: string;
  /** The points that it gives with its current day. */
  points: number;
  /** How many times its day changed. */
  moves: number;
  /** Not null with the birthday discount. */
  birthday_year: number | null;
};

/** Why the day cannot be changed, as the database says it. Undefined when it can. */
export function whyNotMovable(
  { status, booking_date, moves }: Pick<MovableBooking, "status" | "booking_date" | "moves">,
  today: string,
) {
  if (!isActive(status)) return "invalid_status_change";
  if (booking_date <= today) return "too_late_to_move";
  if (moves >= MAX_MOVES) return "too_many_moves";
  return undefined;
}

const factor = (date: string) => (givesDoublePoints(date) ? 2 : 1);

/** The points with another day. The database calculates them the same way. */
export const pointsOn = (
  { points, booking_date }: Pick<MovableBooking, "points" | "booking_date">,
  date: string,
) => Math.trunc(points / factor(booking_date)) * factor(date);

/** What the customer reads before accepting the new day. */
export function describeMove(booking: MovableBooking, date: string, today: string) {
  const { points, status, moves, birthday_year } = booking;
  const confirmed = status === "confirmed";
  const after = pointsOn(booking, date);
  const left = MAX_MOVES - moves - 1;
  // Bookings with the birthday discount do not count for the missions.
  const countsForMissions = confirmed && birthday_year === null;
  return [
    after > points && `Suma ${after} puntos en lugar de ${points}, porque los jueves valen doble.`,
    after < points &&
      `Suma ${after} puntos en lugar de ${points}, porque solo los jueves valen doble.`,
    countsForMissions && "Tus misiones se calculan de nuevo con ese día.",
    (countsForMissions || (confirmed && after < points)) &&
      "Si después no te alcanzan los puntos, se anulan los códigos que todavía no usaste.",
    date === today
      ? "Es hoy: después ya no puedes cambiarlo ni cancelarlo."
      : left > 0
        ? `Después te ${left === 1 ? "queda 1 cambio" : `quedan ${left} cambios`} de día.`
        : "Es el último cambio de día que puedes hacer en este turno.",
  ].filter((line) => line !== false);
}

const DAY_NOT_AVAILABLE = "Ese día ya no está disponible. Elige otro.";

const MESSAGES: Record<string, string> = {
  invalid_status_change: "Este turno ya no se puede cambiar. Revisa su estado en “Mis turnos”.",
  too_late_to_move:
    "Puedes cambiar el día hasta el día anterior al turno. Para cambiarlo ahora, escríbenos.",
  too_many_moves: `Ya cambiaste el día de este turno ${MAX_MOVES} veces, que es el máximo. Si necesitas otro cambio, escríbenos.`,
  same_day: "Tu turno ya es ese día. Elige otro.",
  day_closed: DAY_NOT_AVAILABLE,
  booking_in_the_past: DAY_NOT_AVAILABLE,
  booking_too_far: DAY_NOT_AVAILABLE,
  birthday_not_available:
    "Este turno tiene el descuento de cumpleaños, y ese día no lo incluye. Elige otro.",
  booking_not_found: "Ese turno ya no existe.",
};

/** Explains why the database refused to change the day. */
export function moveErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos cambiar el día. Intenta de nuevo.";
}
