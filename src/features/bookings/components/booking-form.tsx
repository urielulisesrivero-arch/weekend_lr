"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { BIRTHDAY_DISCOUNT_PERCENT } from "@/features/birthday-discount/domain/birthday";
import { ReceiptUpload } from "@/features/payments/components/receipt-upload";
import { describeMyBalance, describeRest } from "@/features/payments/domain/balance";
import { discountedPrice } from "@/features/points/domain/reward";
import type { Redemption } from "@/features/points/server/points";
import type { OpenDate } from "@/features/schedule/domain/open-dates";
import { ServiceIcon } from "@/features/services/components/service-icon";
import { formatPesos } from "@/features/services/domain/price";
import type { Service } from "@/features/services/server/list-services";
import { PaymentDetails } from "@/features/settings/components/payment-details";
import type { ShopSettings } from "@/features/settings/domain/settings";
import { Icon } from "@/shared/components/icon";
import { BIRTHDAY, describeMissing } from "../domain/booking";
import { createBooking } from "../server/actions";
import { DayCalendar } from "./day-calendar";

type Props = {
  customerId: string;
  /** The money in favor, in cents. Below zero, the customer owes money. */
  balance: number;
  /** The days when the customer can use the birthday discount. */
  birthdayDates: string[];
  services: Service[];
  /** The days of the calendar, also the closed ones. */
  days: string[];
  dates: OpenDate[];
  /** Discount codes that the customer has not used yet. */
  codes: Redemption[];
  settings: ShopSettings;
};

export function BookingForm(props: Props) {
  const { customerId, balance, birthdayDates, services, days, dates, codes, settings } = props;
  const [state, action, pending] = useActionState(createBooking, {});
  const statusId = useId();
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState("");
  const [discount, setDiscount] = useState("");
  const [receiptPath, setReceiptPath] = useState("");
  const [wantsBalance, setWantsBalance] = useState(true);
  // Looked up on every render, because a choice can stop being available.
  const usesBalance = balance > 0 && wantsBalance;
  const service = services.find((item) => item.id === serviceId);
  const day = dates.find((item) => item.date === date);
  const discounts = [
    ...(day && birthdayDates.includes(day.date)
      ? [{ value: BIRTHDAY, percent: BIRTHDAY_DISCOUNT_PERCENT, label: "por tu cumpleaños" }]
      : []),
    ...codes.map((item) => ({
      value: item.code,
      percent: item.discount_percent,
      label: `con el código ${item.code}`,
    })),
  ];
  const chosen = discounts.find((item) => item.value === discount);
  const price =
    service &&
    (chosen ? discountedPrice(service.price_cents, chosen.percent) : service.price_cents);
  const missing = describeMissing({
    service: Boolean(service),
    day: Boolean(day),
    payment: usesBalance || receiptPath !== "",
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    // Without this, React clears the form when the booking is refused.
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  return (
    <form onSubmit={submit} aria-label="Reservar un turno" className="booking">
      <div>
        <fieldset>
          <legend>
            <span className="step">1</span> Elige el servicio
          </legend>
          {services.map((item) => (
            <p key={item.id}>
              <label className="option">
                <input
                  type="radio"
                  name="service_id"
                  value={item.id}
                  checked={item.id === serviceId}
                  onChange={() => setServiceId(item.id)}
                />
                <ServiceIcon name={item.name} />
                <span>{item.name}</span>{" "}
                <strong className="price">${formatPesos(item.price_cents)}</strong>
              </label>
            </p>
          ))}
        </fieldset>
        <DayCalendar
          days={days}
          dates={dates}
          birthdayDates={birthdayDates}
          value={day?.date ?? ""}
          onChange={setDate}
        />
        {/* Always on the page, so screen readers announce the hours of each day. */}
        <div aria-live="polite">
          {day && (
            <p className="note">
              <Icon name="clock" />
              <span>
                <strong>{day.label}.</strong> Ese día atendemos {day.hours}. Puedes venir en
                cualquier momento.
              </span>
            </p>
          )}
        </div>
      </div>
      <div className="pay">
        <h2>
          <span className="step">3</span> Paga y reserva
        </h2>
        {discounts.length > 0 && (
          <p>
            <label htmlFor="discount">Descuento</label>
            <br />
            <select
              id="discount"
              name="discount"
              value={chosen?.value ?? ""}
              onChange={(event) => setDiscount(event.target.value)}
            >
              <option value="">Sin descuento</option>
              {discounts.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.percent}% {item.label}
                </option>
              ))}
            </select>
          </p>
        )}
        {chosen?.value === BIRTHDAY && (
          <p>Muestra tu DNI físico en la barbería. Este turno no suma puntos.</p>
        )}
        {balance !== 0 && <p>{describeMyBalance(balance)}</p>}
        {balance > 0 && (
          <p>
            <label>
              <input
                type="checkbox"
                checked={wantsBalance}
                onChange={(event) => setWantsBalance(event.target.checked)}
              />{" "}
              Usar mi plata a favor
            </label>
          </p>
        )}
        {usesBalance && price !== undefined && (
          <p className="card">
            <strong>Total: ${formatPesos(price)}</strong> {describeRest(balance, price)}
          </p>
        )}
        {/* Hidden and not removed, so a receipt that is already uploaded is kept. */}
        <div hidden={usesBalance}>
          <PaymentDetails settings={settings} total={price} />
          <ReceiptUpload customerId={customerId} onChange={setReceiptPath} />
        </div>
        <input type="hidden" name="balance_cents" value={usesBalance ? balance : ""} />
        <input type="hidden" name="receipt_path" value={receiptPath} />
        <input type="hidden" name="price_cents" value={price ?? ""} />
        <button className="wide" disabled={pending || missing !== ""} aria-describedby={statusId}>
          <Icon name="check" />
          {pending ? "Reservando…" : "Reservar turno"}
        </button>
        {/* Always on the page, because screen readers only announce the changes of what they know. */}
        <p id={statusId} role="status">
          {pending ? "Estamos reservando tu turno." : missing}
        </p>
        {state.message && <p role="alert">{state.message}</p>}
      </div>
    </form>
  );
}
