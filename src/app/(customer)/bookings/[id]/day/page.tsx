import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireProfile } from "@/features/auth/server/session";
import { listBirthdayDates } from "@/features/birthday-discount/server/birthday-dates";
import { MoveForm } from "@/features/bookings/components/move-form";
import { describeBooked, isUnpaid } from "@/features/bookings/domain/booking";
import { moveErrorMessage, whyNotMovable } from "@/features/bookings/domain/move";
import { listCustomerBookings } from "@/features/bookings/server/list-bookings";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { listCalendarDays, listOpenDates } from "@/features/schedule/domain/open-dates";
import { formatDay } from "@/features/schedule/domain/opening-day";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Cambiar el día" };

export default async function MoveBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const [profile, { id }] = await Promise.all([requireProfile(), params]);
  const booking = (await listCustomerBookings(profile.id)).find((item) => item.id === id);
  if (!booking) notFound();

  const today = shopToday();
  const reason = whyNotMovable(booking, today);
  const back = <Link href="/bookings">Volver a Mis turnos</Link>;
  const current = (
    <p>
      Tu turno es el <strong>{formatDay(booking.booking_date).toLowerCase()}</strong> (
      {describeBooked(booking)}).
    </p>
  );
  if (reason) {
    return (
      <>
        <h1>Cambiar el día</h1>
        {current}
        <p className="card">{moveErrorMessage({ message: reason })}</p>
        <p>{back}</p>
      </>
    );
  }
  const hasBirthday = booking.birthday_year !== null;
  const [days, closed, special, birthdayDates] = await Promise.all([
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
    hasBirthday ? listBirthdayDates(booking.id) : null,
  ]);
  return (
    <>
      <h1>Cambiar el día</h1>
      {current}
      <p>
        {isUnpaid(booking)
          ? "El precio no cambia, y lo pagas en el local como antes."
          : "No pagas de nuevo: el precio y tu pago quedan igual."}
        {hasBirthday &&
          " Como tiene el descuento de cumpleaños, solo puedes pasarlo a otro de los días de tu descuento."}
      </p>
      <MoveForm
        booking={booking}
        today={today}
        days={listCalendarDays()}
        dates={listOpenDates(
          days,
          closed.map((item) => item.closed_on),
          special,
        )}
        birthdayDates={birthdayDates}
      />
      <p>{back}</p>
    </>
  );
}
