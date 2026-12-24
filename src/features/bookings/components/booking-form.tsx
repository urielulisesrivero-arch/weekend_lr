"use client";

import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { ReceiptUpload } from "@/features/payments/components/receipt-upload";
import { discountedPrice } from "@/features/points/domain/reward";
import type { Redemption } from "@/features/points/server/points";
import type { OpenDate } from "@/features/schedule/domain/open-dates";
import { formatPesos } from "@/features/services/domain/price";
import type { Service } from "@/features/services/server/list-services";
import { createBooking } from "../server/actions";

type Props = {
  customerId: string;
  services: Service[];
  dates: OpenDate[];
  /** Discount codes that the customer has not used yet. */
  codes: Redemption[];
  /** The payment details, shown between the total and the receipt. */
  children: ReactNode;
};

export function BookingForm({ customerId, services, dates, codes, children }: Props) {
  const [state, action, pending] = useActionState(createBooking, {});
  const [serviceId, setServiceId] = useState("");
  const [date, setDate] = useState("");
  const [code, setCode] = useState("");
  const [receiptPath, setReceiptPath] = useState("");
  // Looked up on every render, because a choice can stop being available.
  const service = services.find((item) => item.id === serviceId);
  const day = dates.find((item) => item.date === date);
  const redemption = codes.find((item) => item.code === code);
  const price =
    service &&
    (redemption
      ? discountedPrice(service.price_cents, redemption.discount_percent)
      : service.price_cents);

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
            <label>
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
      <p>
        <label htmlFor="date">Día</label>
        <br />
        <select
          id="date"
          name="date"
          value={day?.date ?? ""}
          onChange={(event) => setDate(event.target.value)}
        >
          <option value="">Elige un día</option>
          {dates.map((item) => (
            <option key={item.date} value={item.date}>
              {item.label}
            </option>
          ))}
        </select>
      </p>
      {day && <p>Ese día atendemos de {day.hours}. Puedes venir en cualquier momento.</p>}
      {codes.length > 0 && (
        <p>
          <label htmlFor="redemption_code">Descuento</label>
          <br />
          <select
            id="redemption_code"
            name="redemption_code"
            value={redemption?.code ?? ""}
            onChange={(event) => setCode(event.target.value)}
          >
            <option value="">Sin descuento</option>
            {codes.map((item) => (
              <option key={item.code} value={item.code}>
                {item.discount_percent}% con el código {item.code}
              </option>
            ))}
          </select>
        </p>
      )}
      {price !== undefined && (
        <p>
          <strong>Total a transferir: ${formatPesos(price)}</strong>
        </p>
      )}
      {children}
      <ReceiptUpload customerId={customerId} onChange={setReceiptPath} />
      <input type="hidden" name="receipt_path" value={receiptPath} />
      <input type="hidden" name="price_cents" value={price ?? ""} />
      <button disabled={pending || !service || !day || !receiptPath}>Reservar</button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
