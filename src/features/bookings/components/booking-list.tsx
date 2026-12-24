import { formatPesos } from "@/features/services/domain/price";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { BOOKING_STATUS_LABELS, isActive } from "../domain/booking";
import type { CustomerBooking } from "../server/list-bookings";

export function BookingList({ bookings }: { bookings: CustomerBooking[] }) {
  if (bookings.length === 0) return <p>Todavía no tienes turnos.</p>;
  return (
    <ul>
      {bookings.map((booking) => (
        <li key={booking.id}>
          {formatDay(booking.booking_date)}: {booking.services.name}, $
          {formatPesos(booking.price_cents)}. {BOOKING_STATUS_LABELS[booking.status]}.
          {booking.birthday_year !== null &&
            isActive(booking.status) &&
            " Tiene el descuento de cumpleaños: muestra tu DNI físico en la barbería."}
        </li>
      ))}
    </ul>
  );
}
