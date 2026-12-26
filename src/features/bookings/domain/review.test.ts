import { expect, it } from "vitest";
import { bookingMessage, parsePage, parseView, reviewErrorMessage, reviewOptions } from "./review";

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

it("opens the pending bookings unless the address names another list", () => {
  expect(parseView("history")).toBe("history");
  for (const value of [undefined, "other", ["history"]]) expect(parseView(value)).toBe("pending");
});

it("opens the first page unless the address has a valid number", () => {
  expect(parsePage("12")).toBe(12);
  for (const value of [undefined, "0", "-1", "1.5", "99999", ["2"]])
    expect(parsePage(value)).toBe(1);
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
