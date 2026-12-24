import { formatPesos } from "@/features/services/domain/price";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { weekdayName } from "@/features/schedule/domain/opening-day";
import { BOOKING_STATUS_LABELS } from "../domain/booking";
import type { CustomerBooking } from "../server/list-bookings";

export function BookingList({ bookings }: { bookings: CustomerBooking[] }) {
  if (bookings.length === 0) return <p>Todavía no tienes turnos.</p>;
  return (
    <ul>
      {bookings.map((booking) => (
        <li key={booking.id}>
          {weekdayName(new Date(booking.booking_date).getUTCDay())}{" "}
          {formatDate(booking.booking_date)}: {booking.services.name}, $
          {formatPesos(booking.price_cents)}. {BOOKING_STATUS_LABELS[booking.status]}.
        </li>
      ))}
    </ul>
  );
}
