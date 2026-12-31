"use client";

import { useActionState } from "react";
import { formatPesos } from "@/features/services/domain/price";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { PLACE_URL, SHOP_ADDRESS } from "@/features/settings/domain/place";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { Icon } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";
import { ResultMessage } from "@/shared/components/result-message";
import {
  describeBooked,
  describeDay,
  describeStatus,
  isActive,
  isPaymentInFavor,
  isUnpaid,
  SHOP_PAYMENT_NOTICE,
} from "../domain/booking";
import { canCancel, cancelWarning } from "../domain/cancel";
import { whyNotMovable } from "../domain/move";
import { cancelBooking } from "../server/actions";
import type { CustomerBooking } from "../server/list-bookings";
import { BookingNotice } from "./booking-notice";
import { DayLeaf } from "./day-leaf";

/** `hours` is like "de 10:30 a 13:30", or empty when the shop closed that day after the booking. */
type UpcomingBooking = CustomerBooking & {
  hours?: string;
  /** What is left to pay at the shop, in cents. */
  to_pay: number;
};

type Props = { upcoming: UpcomingBooking[]; past: CustomerBooking[]; today: string };

export function BookingList({ upcoming, past, today }: Props) {
  // Kept for both lists, because a booking changes list when it is cancelled.
  const [state, action, pending] = useActionState(cancelBooking, {});
  return (
    <>
      {state.message ? <ResultMessage state={state} /> : <BookingNotice />}
      {upcoming.length > 0 ? (
        <>
          <h2>Próximos</h2>
          <ul className="tickets">
            {upcoming.map((booking) => (
              <li key={booking.id}>
                <BookingSummary booking={booking} today={today} />
                {booking.to_pay > 0 && (
                  <p>
                    <strong>En la barbería pagas ${formatPesos(booking.to_pay)}.</strong>
                    {isUnpaid(booking) && ` ${SHOP_PAYMENT_NOTICE}`}
                  </p>
                )}
                {booking.hours ? (
                  <div className="facts">
                    <p>
                      <Icon name="clock" /> Atendemos {booking.hours}
                    </p>
                    <p>
                      <Icon name="pin" />{" "}
                      <a href={PLACE_URL} target="_blank" rel="noreferrer">
                        {SHOP_ADDRESS}
                      </a>
                    </p>
                  </div>
                ) : (
                  <p>
                    <strong>
                      Ese día ahora está cerrado.{" "}
                      {whyNotMovable(booking, today)
                        ? "Escríbenos antes de venir."
                        : "Cambia el día de tu turno o escríbenos."}
                    </strong>
                  </p>
                )}
                {!whyNotMovable(booking, today) && (
                  <p>
                    <Link
                      className="button quiet"
                      href={`/bookings/${booking.id}/day`}
                      aria-label={`Cambiar el día: ${describeBooked(booking)} del ${formatDay(booking.booking_date).toLowerCase()}`}
                    >
                      <Icon name="calendar" />
                      Cambiar el día
                    </Link>
                  </p>
                )}
                {canCancel(booking, today) && (
                  <ConfirmButton
                    label="Cancelar turno"
                    icon="close"
                    tone="danger"
                    name={`Cancelar turno: ${describeBooked(booking)} del ${formatDay(booking.booking_date).toLowerCase()}`}
                    warning={`${whyNotMovable(booking, today) ? "" : "Si solo necesitas otro día, puedes cambiarlo sin cancelar ni pagar de nuevo. "}${cancelWarning(booking)}`}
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
              <Icon name="book" />
              Reservar un turno
            </Link>
          </p>
        </>
      )}
      {past.length > 0 && (
        <>
          <h2>Anteriores y cancelados</h2>
          <ul className="tickets past">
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

const STATUS_ICONS = {
  pending: "clock",
  confirmed: "check",
  rejected: "close",
  cancelled: "close",
  no_show: "absent",
} as const;

function BookingSummary({ booking, today }: { booking: CustomerBooking; today: string }) {
  return (
    <>
      <DayLeaf
        date={booking.booking_date}
        today={today}
        label={formatDay(booking.booking_date)}
        status={booking.status}
      />
      <div className="ticket-title">
        <strong>{describeBooked(booking)}</strong>{" "}
        <strong className="price">${formatPesos(booking.price_cents)}</strong>
      </div>
      <p>
        <span className={`badge ${booking.status}`}>
          <Icon name={STATUS_ICONS[booking.status]} />
          {describeStatus(booking)}
        </span>
        {isPaymentInFavor(booking) && " El pago quedó a tu favor."}
        {booking.birthday_year !== null &&
          isActive(booking.status) &&
          " Tiene el descuento de cumpleaños: muestra tu DNI físico en la barbería."}{" "}
        {describeDay(booking, today)}
      </p>
      {booking.rejection_reason && <p>Motivo: {booking.rejection_reason}</p>}
    </>
  );
}
