"use client";

import { useActionState } from "react";
import { formatPesos } from "@/features/services/domain/price";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { ResultMessage } from "@/shared/components/result-message";
import { BOOKING_STATUS_LABELS, isActive, isPaymentInFavor } from "../domain/booking";
import { canCancel, cancelWarning } from "../domain/cancel";
import { cancelBooking } from "../server/actions";
import type { CustomerBooking } from "../server/list-bookings";
import { ReservedNotice } from "./reserved-notice";

export function BookingList({ bookings, today }: { bookings: CustomerBooking[]; today: string }) {
  const [state, action, pending] = useActionState(cancelBooking, {});
  if (bookings.length === 0) return <p>Todavía no tienes turnos.</p>;
  return (
    <>
      {state.message ? <ResultMessage state={state} /> : <ReservedNotice />}
      <ul>
        {bookings.map((booking) => {
          const day = formatDay(booking.booking_date);
          return (
            <li key={booking.id}>
              <p>
                <strong>{day}</strong>: {booking.services.name}, ${formatPesos(booking.price_cents)}
                .{" "}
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
              {canCancel(booking, today) && (
                <ConfirmButton
                  label="Cancelar"
                  name={`Cancelar: ${booking.services.name} del ${day.toLowerCase()}`}
                  warning={cancelWarning(booking)}
                  action={action}
                  disabled={pending}
                >
                  <input type="hidden" name="id" value={booking.id} />
                </ConfirmButton>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
