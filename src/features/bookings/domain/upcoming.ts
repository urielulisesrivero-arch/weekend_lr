import { isActive, type BookingStatus } from "./booking";

/** Separates the bookings to come, soonest first, from the rest, which keep their order. */
export function splitBookings<Booking extends { status: BookingStatus; booking_date: string }>(
  bookings: Booking[],
  today: string,
) {
  const isUpcoming = (booking: Booking) =>
    isActive(booking.status) && booking.booking_date >= today;
  return {
    upcoming: bookings
      .filter(isUpcoming)
      .sort((a, b) => a.booking_date.localeCompare(b.booking_date)),
    past: bookings.filter((booking) => !isUpcoming(booking)),
  };
}
