import { describe, expect, it } from "vitest";
import { describeStatus } from "./booking";
import {
  bookingMessage,
  describeStatusToAdmin,
  describeUrgency,
  parseView,
  reviewAction,
  reviewErrorMessage,
  reviewOptions,
} from "./review";

const today = "2026-12-24";

it.each([
  ["pending", "2026-12-26", ["confirmed", "rejected", "cancelled"]],
  ["confirmed", "2026-12-25", ["cancelled"]],
  ["confirmed", "2026-12-24", ["cancelled", "no_show"]],
  ["confirmed", "2026-12-23", ["cancelled", "no_show"]],
  ["rejected", "2026-12-23", []],
  ["cancelled", "2026-12-23", []],
  ["no_show", "2026-12-23", []],
] as const)("offers the changes of a %s booking for %s", (status, booking_date, expected) => {
  expect(reviewOptions({ status, pay_at_shop: false, booking_date }, today)).toEqual(expected);
});

it.each([
  ["pending", false, "Pendiente: falta que confirmemos el pago"],
  ["pending", true, "Pendiente: falta que lo confirmemos"],
  ["confirmed", true, "Confirmado"],
  ["rejected", true, "Rechazado"],
  ["cancelled", true, "Cancelado"],
] as const)(
  "says the same to the customer and the admin about a %s booking, paid with the balance %s",
  (status, paid_with_balance, expected) => {
    expect(describeStatus({ status, paid_with_balance, pay_at_shop: false })).toBe(expected);
    expect(describeStatusToAdmin({ status, paid_with_balance, pay_at_shop: false })).toBe(expected);
  },
);

it("tells each one in their own words that the customer did not come", () => {
  const booking = { status: "no_show", paid_with_balance: false, pay_at_shop: false } as const;
  expect(describeStatus(booking)).toBe("No asististe");
  expect(describeStatusToAdmin(booking)).toBe("El cliente no vino");
});

it.each([
  ["2026-12-22", "Su día ya pasó.", true],
  ["2026-12-23", "Su día ya pasó.", true],
  ["2026-12-24", "Es hoy.", false],
  ["2026-12-25", "Es mañana.", false],
])("highlights a pending booking for %s", (booking_date, title, late) => {
  const booking = {
    status: "pending",
    paid_with_balance: false,
    pay_at_shop: false,
    booking_date,
  } as const;
  expect(describeUrgency(booking, today)).toMatchObject({ title, late });
});

it("does not highlight a pending booking for later, nor one with an answer", () => {
  const booking = { paid_with_balance: false, pay_at_shop: false, booking_date: "2026-12-26" };
  expect(describeUrgency({ ...booking, status: "pending" }, today)).toBeUndefined();
  for (const status of ["confirmed", "rejected", "cancelled", "no_show"] as const) {
    expect(describeUrgency({ ...booking, status, booking_date: today }, today)).toBeUndefined();
  }
  const newYear = { ...booking, status: "pending", booking_date: "2027-01-01" } as const;
  expect(describeUrgency(newYear, "2026-12-31")?.title).toBe("Es mañana.");
});

it("says what happens with the money of a pending booking whose day passed", () => {
  const booking = { status: "pending", pay_at_shop: false, booking_date: "2026-12-23" } as const;
  const advice = (paid_with_balance: boolean) =>
    describeUrgency({ ...booking, paid_with_balance }, today)!.advice;
  expect(advice(false)).toContain("Si pagó y no vino, acuerda otro día");
  expect(advice(true)).toContain("la plata vuelve a su saldo");
});

it("opens the pending bookings unless the address names another list", () => {
  expect(parseView("history")).toBe("history");
  for (const value of [undefined, "other", ["history"]]) expect(parseView(value)).toBe("pending");
});

it("explains why a change was refused", () => {
  expect(reviewErrorMessage({ message: "invalid_status_change" })).toContain("ya había cambiado");
  expect(reviewErrorMessage({ message: "anything else" })).toContain("Intenta de nuevo");
});

it("starts the message to a customer with the day and the service", () => {
  expect(bookingMessage("Corte y barba", "Jueves 24/12/2026")).toBe(
    "Hola, te escribimos de Weekend por tu turno del jueves 24/12/2026 (Corte y barba).",
  );
});

describe("a booking to pay at the shop", () => {
  const booking = {
    status: "pending",
    paid_with_balance: false,
    pay_at_shop: true,
    price_cents: 1500000,
  } as const;

  it("tells each one what is missing", () => {
    expect(describeStatus(booking)).toBe("Reservado: pagas en el local");
    expect(describeStatusToAdmin(booking)).toBe("Paga en el local");
    expect(describeStatus({ ...booking, status: "confirmed" })).toBe("Confirmado");
  });

  it("offers to collect it, and from its day, to say that the customer did not come", () => {
    const options = (booking_date: string) => reviewOptions({ ...booking, booking_date }, today);
    expect(options("2026-12-25")).toEqual(["confirmed", "cancelled"]);
    expect(options(today)).toEqual(["confirmed", "no_show", "cancelled"]);
    expect(options("2026-12-23")).toEqual(["confirmed", "no_show", "cancelled"]);
  });

  it("asks before recording the payment, and never promises money in favor", () => {
    expect(reviewAction("confirmed", booking)).toMatchObject({ label: "Cobré $15.000" });
    expect(reviewAction("confirmed", booking).warning).toContain("solo si ya pagó");
    for (const status of ["cancelled", "no_show"] as const) {
      expect(reviewAction(status, booking).warning).toContain("no debe nada");
    }
    const paid = { ...booking, status: "confirmed" } as const;
    expect(reviewAction("no_show", paid).warning).toContain("El pago queda a favor");
  });

  it("is only urgent when its day passed", () => {
    const urgency = (booking_date: string) => describeUrgency({ ...booking, booking_date }, today);
    expect(urgency("2026-12-23")).toMatchObject({ title: "Su día ya pasó.", late: true });
    expect(urgency(today)).toBeUndefined();
    expect(urgency("2026-12-25")).toBeUndefined();
  });
});
