import { formatDay } from "@/features/schedule/domain/opening-day";
import { PhoneLink } from "@/features/users/components/phone-link";
import { describeBooked } from "../domain/booking";
import { closedDayMessage, type ClosedDayBooking } from "../domain/closed-days";

/** The customers to talk to, until their bookings are cancelled or the day opens again. */
export function ClosedDayBookings({ bookings }: { bookings: ClosedDayBooking[] }) {
  if (bookings.length === 0) return null;
  return (
    <section aria-labelledby="closed-day-bookings-title">
      <h2 id="closed-day-bookings-title">Turnos en días cerrados</h2>
      <p>Habla con estos clientes. Los turnos siguen en pie hasta que los canceles en “Turnos”.</p>
      <ul className="rows">
        {bookings.map((booking) => (
          <li key={booking.id}>
            <span>
              <strong>{booking.customer.full_name}</strong>: {formatDay(booking.booking_date)},{" "}
              {describeBooked(booking)},{" "}
              {booking.status === "confirmed" ? "confirmado" : "pendiente"}.
            </span>{" "}
            <PhoneLink customer={booking.customer} message={closedDayMessage(booking)} />
          </li>
        ))}
      </ul>
    </section>
  );
}
