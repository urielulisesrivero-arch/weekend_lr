"use client";

import { useActionState } from "react";
import { describeBalance } from "@/features/payments/domain/balance";
import { RECEIPT_DAYS } from "@/features/payments/domain/receipt";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { formatPesos } from "@/features/services/domain/price";
import { PhoneLink } from "@/features/users/components/phone-link";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { Icon } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";
import { ResultMessage } from "@/shared/components/result-message";
import type { FormState } from "@/shared/lib/form-state";
import { describeBooked, isActive, isPaymentInFavor, isUnpaid } from "../domain/booking";
import { describeRepeatedReceipt } from "../domain/repeated-receipt";
import { whyNotReschedulable } from "../domain/reschedule";
import {
  bookingMessage,
  describeStatusToAdmin,
  describeUrgency,
  reviewOptions,
} from "../domain/review";
import { collectDifference, reviewBooking } from "../server/actions";
import type { BookingToReview } from "../server/list-bookings-to-review";
import { DayLeaf } from "./day-leaf";
import { ReviewButton } from "./review-button";

export function BookingsReview({
  bookings,
  today,
}: {
  bookings: BookingToReview[];
  today: string;
}) {
  // Kept for the whole list, because a booking leaves it when its status changes.
  const [state, action, pending] = useActionState(
    (previous: FormState, formData: FormData) =>
      (formData.has("amount_cents") ? collectDifference : reviewBooking)(previous, formData),
    {},
  );
  return (
    <>
      <ResultMessage state={state} />
      {bookings.length === 0 && (
        <p className="empty">
          <Icon name="calendar" />
          No hay turnos en esta lista.
        </p>
      )}
      <ul className="tickets admin">
        {bookings.map((booking) => {
          const { customer } = booking;
          const day = formatDay(booking.booking_date);
          if (!customer) {
            return (
              <li key={booking.id}>
                <h2>{day}: cliente eliminado</h2>
                <p>
                  {describeBooked(booking)}, ${formatPesos(booking.price_cents)}.
                </p>
                <p>
                  <span className={`badge ${booking.status}`}>
                    {describeStatusToAdmin(booking)}.
                  </span>
                </p>
              </li>
            );
          }
          const isVisit = customer.email === null;
          const urgency = describeUrgency(booking, today);
          const title = `el turno de ${customer.full_name} del ${day.toLowerCase()}`;
          return (
            <li key={booking.id}>
              <DayLeaf
                date={booking.booking_date}
                today={today}
                label={day}
                status={booking.status}
              />
              <h2 className="ticket-title">
                <span>{customer.full_name}</span>{" "}
                <span className="price">${formatPesos(booking.price_cents)}</span>
              </h2>
              <p>
                {describeBooked(booking)}, suma {booking.points}{" "}
                {booking.points === 1 ? "punto" : "puntos"}{" "}
                <span className={`badge ${booking.status}`}>{describeStatusToAdmin(booking)}</span>
                {isPaymentInFavor(booking) && " El pago quedó a favor del cliente."}
              </p>
              {urgency && (
                <p className={urgency.late ? "note late" : "note"}>
                  <Icon name="clock" />
                  <span>
                    <strong>{urgency.title}</strong> {urgency.advice}
                  </span>
                </p>
              )}
              {booking.repeated.length > 0 && (
                <p className="note late">
                  <Icon name="copy" />
                  <span>{describeRepeatedReceipt(booking.repeated)}</span>
                </p>
              )}
              {booking.rejection_reason && <p>Motivo: {booking.rejection_reason}</p>}
              {booking.birthday_year !== null && customer.birth_date && (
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
              {booking.balance !== 0 && <p>Saldo de hoy: {describeBalance(booking.balance)}.</p>}
              {booking.to_collect > 0 && (
                <p>
                  <strong>Falta cobrar ${formatPesos(booking.to_collect)} en el local.</strong>
                </p>
              )}
              {isVisit && isActive(booking.status) && (
                <p>Es una visita cargada en el panel. Si fue un error, quítala en sus visitas.</p>
              )}
              <p className="links">
                {booking.paid_with_balance ? (
                  <span>Pagado con su plata a favor, sin comprobante.</span>
                ) : booking.pay_at_shop ? (
                  booking.was_confirmed &&
                  booking.status !== "rejected" && <span>Pagó en el local.</span>
                ) : booking.receipt_deleted ? (
                  <span>El comprobante se borra a los {RECEIPT_DAYS} días.</span>
                ) : (
                  <a
                    className="button quiet"
                    href={`/admin/bookings/${booking.id}/receipt`}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Ver comprobante de ${customer.full_name} del ${day}`}
                  >
                    <Icon name="receipt" />
                    Ver comprobante
                  </a>
                )}
                <PhoneLink
                  customer={customer}
                  message={bookingMessage(describeBooked(booking), day)}
                />
                <Link
                  className="button quiet"
                  href={`/admin/users/${customer.id}`}
                  aria-label={`${isVisit ? "Ver las visitas" : "Saldo y notas"} de ${customer.full_name}, turno del ${day}`}
                >
                  <Icon name={isVisit ? "user" : "wallet"} />
                  {isVisit ? "Ver las visitas" : "Saldo y notas"}
                </Link>
              </p>
              <div className="actions">
                {/* Cancelling a visit here would leave money in favor that nobody paid. */}
                {!isVisit &&
                  reviewOptions(booking, today).map((status) => (
                    <ReviewButton
                      key={status}
                      booking={booking}
                      status={status}
                      title={title}
                      action={action}
                      disabled={pending}
                    />
                  ))}
                {!whyNotReschedulable(booking, today) && (
                  <Link
                    className="button quiet"
                    href={`/admin/bookings/${booking.id}/day`}
                    aria-label={`Pasar a otro día: ${title}`}
                  >
                    <Icon name="calendar" />
                    Pasar a otro día
                  </Link>
                )}
                {booking.to_collect > 0 && !isUnpaid(booking) && (
                  <ConfirmButton
                    label={`Cobré $${formatPesos(booking.to_collect)}`}
                    name={`Cobré $${formatPesos(booking.to_collect)}: ${title}`}
                    warning="Confirma solo si ya pagó la diferencia en el local. Su cuenta queda al día."
                    icon="wallet"
                    action={action}
                    disabled={pending}
                  >
                    <input type="hidden" name="id" value={booking.id} />
                    <input type="hidden" name="amount_cents" value={booking.to_collect} />
                  </ConfirmButton>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
