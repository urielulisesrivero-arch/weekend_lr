"use client";

import { startTransition, useActionState, useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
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
import { BIRTHDAY, describeMissing, MAX_PEOPLE, SHOP_PAYMENT_NOTICE } from "../domain/booking";
import { createBooking } from "../server/actions";
import { DayCalendar } from "./day-calendar";

type Props = {
  customerId: string;
  /** The money in favor, in cents. Below zero, the customer owes money. */
  balance: number;
  /** Whether they already have a booking to pay at the shop, because only one is allowed. */
  hasUnpaid: boolean;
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
  const { customerId, balance, hasUnpaid, birthdayDates, services, days, dates, codes, settings } =
    props;
  const [state, action, pending] = useActionState(createBooking, {});
  const statusId = useId();
  const [serviceId, setServiceId] = useState("");
  /** The people who come with the customer. The key keeps each one in its place in the page. */
  const [companions, setCompanions] = useState<{ key: number; serviceId: string }[]>([]);
  const nextKey = useRef(0);
  const addButton = useRef<HTMLButtonElement>(null);
  const [date, setDate] = useState("");
  const [discount, setDiscount] = useState("");
  const [receiptPath, setReceiptPath] = useState("");
  const [wantsBalance, setWantsBalance] = useState(true);
  const [wantsShop, setWantsShop] = useState(false);
  // Looked up on every render, because a choice can stop being available.
  const usesBalance = balance > 0 && wantsBalance;
  const paysAtShop = !usesBalance && !hasUnpaid && wantsShop;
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
  const companionServices = companions.flatMap(
    ({ serviceId }) => services.find((item) => item.id === serviceId) ?? [],
  );
  const companionsReady = companionServices.length === companions.length;
  // Only the service of the customer has the discount. Without a service for everyone there is no
  // total, so nobody transfers less than what it costs.
  const price =
    service && companionsReady
      ? companionServices.reduce(
          (total, item) => total + item.price_cents,
          chosen ? discountedPrice(service.price_cents, chosen.percent) : service.price_cents,
        )
      : undefined;
  const missing = describeMissing({
    service: Boolean(service),
    companions: companionsReady,
    day: Boolean(day),
    payment: usesBalance || paysAtShop || receiptPath !== "",
  });

  function addCompanion() {
    setCompanions([...companions, { key: nextKey.current++, serviceId: "" }]);
  }

  function removeCompanion(key: number) {
    flushSync(() => setCompanions(companions.filter((item) => item.key !== key)));
    // The button that had the focus is gone.
    addButton.current?.focus();
  }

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
        <div role="group" aria-label="Otras personas" className="companions">
          {companions.map(({ key, serviceId }, index) => (
            <div key={key}>
              <label htmlFor={`companion-${key}`}>Persona {index + 2}</label>
              <select
                id={`companion-${key}`}
                name="companion_service_id"
                value={serviceId}
                autoFocus
                onChange={(event) =>
                  setCompanions(
                    companions.map((item) =>
                      item.key === key ? { key, serviceId: event.target.value } : item,
                    ),
                  )
                }
              >
                <option value="">Elige el servicio</option>
                {services.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} (${formatPesos(item.price_cents)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label={`Quitar persona ${index + 2}`}
                onClick={() => removeCompanion(key)}
              >
                <Icon name="close" />
              </button>
            </div>
          ))}
          {companions.length < MAX_PEOPLE - 1 && (
            <button type="button" ref={addButton} onClick={addCompanion}>
              <Icon name="user" />
              Agregar otra persona
            </button>
          )}
          <p>
            {companions.length > 0
              ? "Pagas el total una sola vez, y los puntos de todos van a tu cuenta."
              : `Un turno puede ser para ${MAX_PEOPLE} personas como máximo.`}
          </p>
        </div>
        <DayCalendar
          legend={
            <>
              <span className="step">2</span> Elige el día
            </>
          }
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
          <p>
            Muestra tu DNI físico en la barbería.{" "}
            {companions.length > 0 ? "Tu servicio" : "Este turno"} no suma puntos. Si no vienes y no
            lo cancelas hasta el día anterior, pierdes el descuento de este año.
          </p>
        )}
        {chosen && companions.length > 0 && <p>El descuento vale solo para tu servicio.</p>}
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
        {!usesBalance && (
          <fieldset>
            <legend>Cómo quieres pagar</legend>
            <p>
              <label className="option">
                <input
                  type="radio"
                  name="payment"
                  checked={!paysAtShop}
                  onChange={() => setWantsShop(false)}
                />
                <Icon name="receipt" />
                <span>Transferir ahora</span>
              </label>
            </p>
            <p>
              <label className="option">
                <input
                  type="radio"
                  name="payment"
                  checked={paysAtShop}
                  disabled={hasUnpaid}
                  onChange={() => setWantsShop(true)}
                />
                <Icon name="wallet" />
                <span>Pagar en el local</span>
              </label>
            </p>
            <p>
              {hasUnpaid
                ? "Ya tienes un turno para pagar en el local. Este tienes que pagarlo por transferencia."
                : SHOP_PAYMENT_NOTICE}
            </p>
          </fieldset>
        )}
        {paysAtShop && (
          <p className="card">
            {price !== undefined && <strong>Total: ${formatPesos(price)}. </strong>}
            Los puntos se suman cuando pagas. Si no puedes venir, cambia el día o cancélalo hasta el
            día anterior.
          </p>
        )}
        {/* Hidden and not removed, so a receipt that is already uploaded is kept. */}
        <div hidden={usesBalance || paysAtShop}>
          <PaymentDetails settings={settings} total={price} />
          <ReceiptUpload customerId={customerId} onChange={setReceiptPath} />
        </div>
        <input type="hidden" name="balance_cents" value={usesBalance ? balance : ""} />
        <input type="hidden" name="pay_at_shop" value={String(paysAtShop)} />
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
