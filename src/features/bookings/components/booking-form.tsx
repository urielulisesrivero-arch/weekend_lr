"use client";

import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { BIRTHDAY_DISCOUNT_PERCENT } from "@/features/birthday-discount/domain/birthday";
import { ReceiptUpload } from "@/features/payments/components/receipt-upload";
import { describeMyBalance, describeRest } from "@/features/payments/domain/balance";
import { discountedPrice } from "@/features/points/domain/reward";
import type { Redemption } from "@/features/points/server/points";
import type { OpenDate } from "@/features/schedule/domain/open-dates";
import { formatPesos } from "@/features/services/domain/price";
import type { Service } from "@/features/services/server/list-services";
import { PaymentDetails } from "@/features/settings/components/payment-details";
import type { ShopSettings } from "@/features/settings/domain/settings";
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
    <form onSubmit={submit} aria-label="Reservar un turno">
      <fieldset>
        <legend>Servicio</legend>
        {services.map((item) => (
          <p key={item.id}>
            <label className="option">
              <input
                type="radio"
                name="service_id"
                value={item.id}
                checked={item.id === serviceId}
                onChange={() => setServiceId(item.id)}
              />{" "}
              {item.name}: ${formatPesos(item.price_cents)}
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
          <p>
            <strong>{day.label}.</strong> Ese día atendemos {day.hours}. Puedes venir en cualquier
            momento.
          </p>
        )}
      </div>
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
      <button disabled={pending || missing !== ""} aria-describedby={statusId}>
        {pending ? "Reservando…" : "Reservar"}
      </button>
      {/* Always on the page, because screen readers only announce the changes of what they know. */}
      <p id={statusId} role="status">
        {pending ? "Estamos reservando tu turno." : missing}
      </p>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
