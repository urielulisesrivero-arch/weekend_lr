import { expect, it } from "vitest";
import type { MovableBooking } from "./move";
import { describeReschedule, rescheduleErrorMessage, whyNotReschedulable } from "./reschedule";

const TODAY = "2026-12-24";

it.each([
  ["pending", false, "2026-12-23", undefined],
  ["pending", false, TODAY, undefined],
  ["pending", false, "2026-12-25", "day_to_come"],
  ["pending", true, "2026-12-23", "invalid_status_change"],
  ["confirmed", false, "2026-12-23", "invalid_status_change"],
  ["rejected", false, "2026-12-23", "invalid_status_change"],
] as const)(
  "for a %s booking, to pay at the shop: %s, on %s: %s",
  (status, pay_at_shop, booking_date, reason) => {
    expect(whyNotReschedulable({ status, pay_at_shop, booking_date }, TODAY)).toBe(reason);
  },
);

it("says the points of the new day, and that the birthday price stays", () => {
  const booking: MovableBooking = {
    status: "pending",
    booking_date: "2026-12-23",
    points: 100,
    moves: 0,
    birthday_year: null,
  };
  const describe = (changes: Partial<MovableBooking>, date: string) =>
    describeReschedule({ ...booking, ...changes }, date).join(" ");
  expect(describe({}, "2026-12-31")).toContain("queda confirmado y suma 200 puntos");
  expect(describe({}, "2026-12-26")).toContain("suma 100 puntos");
  expect(describe({}, "2026-12-26")).not.toContain("cumpleaños");
  expect(describe({ birthday_year: 2026, points: 0 }, "2026-12-31")).toMatch(
    /0 puntos.*cumpleaños/,
  );
});

it("explains why the database refused", () => {
  expect(rescheduleErrorMessage({ message: "day_closed" })).toContain("ya no está disponible");
  expect(rescheduleErrorMessage({ message: "day_to_come" })).toContain("todavía no llegó");
  expect(rescheduleErrorMessage({ message: "booking_not_found" })).toContain("ya no existe");
  expect(rescheduleErrorMessage({ message: "x" })).toContain("Intenta de nuevo");
});
