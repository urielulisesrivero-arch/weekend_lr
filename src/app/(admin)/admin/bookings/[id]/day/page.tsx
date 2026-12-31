import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/features/auth/server/session";
import { MoveForm } from "@/features/bookings/components/move-form";
import { describeBooked } from "@/features/bookings/domain/booking";
import { rescheduleErrorMessage, whyNotReschedulable } from "@/features/bookings/domain/reschedule";
import { getBookingToReschedule } from "@/features/bookings/server/list-bookings-to-review";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { listCalendarDays, listOpenDates } from "@/features/schedule/domain/open-dates";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { getSchedule } from "@/features/schedule/server/schedule";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Pasar a otro día" };

export default async function RescheduleBookingPage({
  params,
}: PageProps<"/admin/bookings/[id]/day">) {
  await requireAdmin();
  const { id } = await params;
  const booking = await getBookingToReschedule(id);
  if (!booking) notFound();

  const today = shopToday();
  const reason = whyNotReschedulable(booking, today);
  const { days, closedDates, specialDates } = await getSchedule();
  return (
    <>
      <h1>Pasar a otro día</h1>
      <p>
        El turno de {booking.customer.full_name} es del{" "}
        <strong>{formatDay(booking.booking_date).toLowerCase()}</strong> ({describeBooked(booking)}
        ).
      </p>
      {reason ? (
        <p className="card">{rescheduleErrorMessage({ message: reason })}</p>
      ) : (
        <>
          <p>
            {booking.paid_with_balance
              ? "Lo pagó con su plata a favor."
              : "Hazlo solo si recibiste el pago."}{" "}
            Antes acuerda el día con el cliente. No paga de nuevo: el precio queda igual.
          </p>
          <MoveForm
            byAdmin
            booking={booking}
            today={today}
            days={listCalendarDays()}
            dates={listOpenDates(days, closedDates, specialDates)}
            birthdayDates={null}
          />
        </>
      )}
      <p>
        <Link href="/admin/bookings">Volver a Turnos</Link>
      </p>
    </>
  );
}
