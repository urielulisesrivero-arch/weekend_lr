"use client";

import { useActionState } from "react";
import { formatPesos } from "@/features/services/domain/price";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { PLACE_URL, SHOP_ADDRESS } from "@/features/settings/domain/place";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { Link } from "@/shared/components/link";
import { ResultMessage } from "@/shared/components/result-message";
import { BOOKING_STATUS_LABELS, isActive, isPaymentInFavor } from "../domain/booking";
import { canCancel, cancelWarning } from "../domain/cancel";
import { cancelBooking } from "../server/actions";
import type { CustomerBooking } from "../server/list-bookings";
import { ReservedNotice } from "./reserved-notice";

/** `hours` is like "de 10:30 a 13:30", or empty when the shop closed that day after the booking. */
type UpcomingBooking = CustomerBooking & { hours?: string };

type Props = { upcoming: UpcomingBooking[]; past: CustomerBooking[]; today: string };

export function BookingList({ upcoming, past, today }: Props) {
  // Kept for both lists, because a booking changes list when it is cancelled.
  const [state, action, pending] = useActionState(cancelBooking, {});
  return (
    <>
      {state.message ? <ResultMessage state={state} /> : <ReservedNotice />}
      {upcoming.length > 0 ? (
        <>
          <h2>Próximos</h2>
          <ul>
            {upcoming.map((booking) => (
              <li key={booking.id}>
                <BookingSummary booking={booking} today={today} />
                <p>
                  {booking.hours ? (
                    <>
                      Ese día atendemos {booking.hours}, en{" "}
                      <a href={PLACE_URL} target="_blank" rel="noreferrer">
                        {SHOP_ADDRESS}
                      </a>
                      .
                    </>
                  ) : (
                    <strong>Ese día ahora está cerrado. Escríbenos antes de venir.</strong>
                  )}
                </p>
                {canCancel(booking, today) && (
                  <ConfirmButton
                    label="Cancelar"
                    name={`Cancelar: ${booking.services.name} del ${formatDay(booking.booking_date).toLowerCase()}`}
                    warning={cancelWarning(booking)}
                    action={action}
                    disabled={pending}
                  >
                    <input type="hidden" name="id" value={booking.id} />
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p>{past.length > 0 ? "No tienes próximos turnos." : "Todavía no tienes turnos."}</p>
          <p>
            <Link className="button" href="/bookings/new">
              Reservar un turno
            </Link>
          </p>
        </>
      )}
      {past.length > 0 && (
        <>
          <h2>Anteriores y cancelados</h2>
          <ul>
            {past.map((booking) => (
              <li key={booking.id}>
                <BookingSummary booking={booking} today={today} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function BookingSummary({ booking, today }: { booking: CustomerBooking; today: string }) {
  return (
    <>
      <p>
        <strong>{formatDay(booking.booking_date)}</strong>: {booking.services.name}, $
        {formatPesos(booking.price_cents)}.{" "}
        <span className={`badge ${booking.status}`}>
          {booking.status === "pending" && booking.paid_with_balance
            ? "Pendiente: falta que lo confirmemos"
            : BOOKING_STATUS_LABELS[booking.status]}
          .
        </span>
        {isPaymentInFavor(booking) && " El pago quedó a tu favor."}
        {booking.birthday_year !== null &&
          isActive(booking.status) &&
          " Tiene el descuento de cumpleaños: muestra tu DNI físico en la barbería."}{" "}
        {isActive(booking.status) &&
          booking.booking_date === today &&
          "Es hoy: para cancelarlo, escríbenos."}
      </p>
      {booking.rejection_reason && <p>Motivo: {booking.rejection_reason}</p>}
    </>
  );
}
