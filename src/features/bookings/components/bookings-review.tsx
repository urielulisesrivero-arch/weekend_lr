"use client";

import { useActionState } from "react";
import { describeBalance } from "@/features/payments/domain/balance";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { formatPesos } from "@/features/services/domain/price";
import { PhoneLink } from "@/features/users/components/phone-link";
import { Link } from "@/shared/components/link";
import { ResultMessage } from "@/shared/components/result-message";
import { isActive, isPaymentInFavor } from "../domain/booking";
import { bookingMessage, describeStatusToAdmin, reviewOptions } from "../domain/review";
import { reviewBooking } from "../server/actions";
import type { BookingToReview } from "../server/list-bookings-to-review";
import { ReviewButton } from "./review-button";

export function BookingsReview({
  bookings,
  today,
}: {
  bookings: BookingToReview[];
  today: string;
}) {
  // Kept for the whole list, because a booking leaves it when its status changes.
  const [state, action, pending] = useActionState(reviewBooking, {});
  return (
    <>
      <ResultMessage state={state} />
      {bookings.length === 0 && <p>No hay turnos en esta lista.</p>}
      <ul>
        {bookings.map((booking) => {
          const { customer } = booking;
          const day = formatDay(booking.booking_date);
          if (!customer) {
            return (
              <li key={booking.id}>
                <h2>{day}: cliente eliminado</h2>
                <p>
                  {booking.services.name}, ${formatPesos(booking.price_cents)}.
                </p>
                <p>
                  <span className={`badge ${booking.status}`}>
                    {describeStatusToAdmin(booking)}.
                  </span>
                </p>
              </li>
            );
          }
          const title = `el turno de ${customer.full_name} del ${day.toLowerCase()}`;
          return (
            <li key={booking.id}>
              <h2>
                {day}: {customer.full_name}
              </h2>
              <p>
                {booking.services.name}, ${formatPesos(booking.price_cents)}. Puntos:{" "}
                {booking.points}. Teléfono:{" "}
                <PhoneLink
                  customer={customer}
                  message={bookingMessage(booking.services.name, day)}
                />
              </p>
              <p>
                <span className={`badge ${booking.status}`}>{describeStatusToAdmin(booking)}.</span>
                {isPaymentInFavor(booking) && " El pago quedó a favor del cliente."}
              </p>
              {booking.rejection_reason && <p>Motivo: {booking.rejection_reason}</p>}
              {booking.birthday_year !== null && (
                <p>
                  Descuento de cumpleaños.
                  {isActive(booking.status) && (
                    <strong>
                      {" "}
                      Pide el DNI físico en el local: debe decir que nació el{" "}
                      {formatDate(customer.birth_date)}.
                    </strong>
                  )}
                </p>
              )}
              <p>
                {booking.balance !== 0 && <>Saldo de hoy: {describeBalance(booking.balance)}. </>}
                <Link
                  href={`/admin/users/${customer.id}`}
                  aria-label={`Saldo y notas de ${customer.full_name}, turno del ${day}`}
                >
                  Saldo y notas
                </Link>
              </p>
              {booking.paid_with_balance ? (
                <p>Pagado con su plata a favor, sin comprobante.</p>
              ) : (
                <p>
                  <a
                    href={`/admin/bookings/${booking.id}/receipt`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Ver comprobante de ${customer.full_name} del ${day}`}
                  >
                    Ver comprobante
                  </a>
                </p>
              )}
              <div className="actions">
                {reviewOptions(booking, today).map((status) => (
                  <ReviewButton
                    key={status}
                    bookingId={booking.id}
                    status={status}
                    title={title}
                    paidWithBalance={booking.paid_with_balance}
                    action={action}
                    disabled={pending}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
