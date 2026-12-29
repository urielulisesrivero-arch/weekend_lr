import { formatDay } from "@/features/schedule/domain/opening-day";
import type { BookingStatus } from "./booking";

/** Another booking that has the same file as receipt. */
export type RepeatedReceipt = {
  booking_date: string;
  status: BookingStatus;
  full_name: string;
};

const STATUS: Record<BookingStatus, string> = {
  pending: "pendiente",
  confirmed: "confirmado",
  rejected: "rechazado",
  cancelled: "cancelado",
  no_show: "el cliente no vino",
};

/** More do not help to decide. */
const SHOWN = 3;
const list = new Intl.ListFormat("es");

/** Only a notice, because one transfer can pay for more than one booking. */
export function describeRepeatedReceipt(others: RepeatedReceipt[]) {
  const bookings = others
    .slice(0, SHOWN)
    .map(
      ({ full_name, booking_date, status }) =>
        `el de ${full_name} del ${formatDay(booking_date).toLowerCase()} (${STATUS[status]})`,
    );
  const rest = others.length - SHOWN;
  if (rest > 0) bookings.push(`${rest} más`);
  return `Este comprobante es el mismo archivo que se usó en ${others.length === 1 ? "otro turno" : "otros turnos"}: ${list.format(bookings)}. Antes de confirmar, revisa que la transferencia alcance para todos.`;
}
