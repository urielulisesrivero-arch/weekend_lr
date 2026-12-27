import { expect, it } from "vitest";
import { describeStatus } from "./booking";
import {
  bookingMessage,
  describeStatusToAdmin,
  parseView,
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
  expect(reviewOptions({ status, booking_date }, today)).toEqual(expected);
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
    expect(describeStatus({ status, paid_with_balance })).toBe(expected);
    expect(describeStatusToAdmin({ status, paid_with_balance })).toBe(expected);
  },
);

it("tells each one in their own words that the customer did not come", () => {
  const booking = { status: "no_show", paid_with_balance: false } as const;
  expect(describeStatus(booking)).toBe("No asististe");
  expect(describeStatusToAdmin(booking)).toBe("El cliente no vino");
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
