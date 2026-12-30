import type { Metadata } from "next";
import { requireProfile } from "@/features/auth/server/session";
import { BookingList } from "@/features/bookings/components/booking-list";
import { isUnpaid } from "@/features/bookings/domain/booking";
import { splitBookings } from "@/features/bookings/domain/upcoming";
import { listCustomerBookings } from "@/features/bookings/server/list-bookings";
import { amountToCollect, describeMyBalance } from "@/features/payments/domain/balance";
import { getMyBalance } from "@/features/payments/server/balance";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { hoursOn } from "@/features/schedule/domain/open-dates";
import { describeShiftsInSentence } from "@/features/schedule/domain/opening-day";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";

export const metadata: Metadata = { title: "Mis turnos" };

export default async function BookingsPage() {
  const profile = await requireProfile();
  const [bookings, balance, days, closed, special] = await Promise.all([
    listCustomerBookings(profile.id),
    getMyBalance(),
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
  ]);
  const today = shopToday();
  const { upcoming, past } = splitBookings(bookings, today);
  const closedDates = closed.map((date) => date.closed_on);
  const withHours = upcoming.map((booking) => {
    const hours = hoursOn(booking.booking_date, days, closedDates, special);
    return {
      ...booking,
      hours: hours && describeShiftsInSentence(hours),
      to_pay: isUnpaid(booking)
        ? booking.price_cents
        : amountToCollect(booking.balance_due_cents, balance),
    };
  });
  return (
    <>
      <h1>Mis turnos</h1>
      {balance !== 0 && (
        <p className="card">
          <strong>{describeMyBalance(balance)}</strong>
        </p>
      )}
      <BookingList upcoming={withHours} past={past} today={today} />
    </>
  );
}
