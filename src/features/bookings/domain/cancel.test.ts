import { expect, it } from "vitest";
import { canCancel, cancelErrorMessage, cancelWarning } from "./cancel";

const TODAY = "2026-12-24";

it.each([
  ["pending", TODAY, true],
  ["confirmed", TODAY, true],
  ["confirmed", "2026-12-26", true],
  ["confirmed", "2026-12-23", false],
  ["rejected", TODAY, false],
  ["cancelled", TODAY, false],
  ["no_show", TODAY, false],
] as const)("for a %s booking on %s, cancelling is %s", (status, booking_date, expected) => {
  expect(canCancel({ status, booking_date }, TODAY)).toBe(expected);
});

it("promises the payment only when the shop already has it", () => {
  const warning = (status: "pending" | "confirmed", paid_with_balance = false) =>
    cancelWarning({ status, paid_with_balance });
  expect(warning("confirmed")).toContain("el pago queda a tu favor");
  expect(warning("pending", true)).toContain("el pago queda a tu favor");
  expect(warning("pending")).toContain("ni queda a tu favor");
});

it.each([
  ["invalid_status_change", "Este turno ya había cambiado"],
  ["booking_in_the_past", "ya pasó"],
  ["booking_not_found", "ya no existe"],
  ["anything else", "No pudimos cancelar"],
])("explains %s", (message, text) => {
  expect(cancelErrorMessage({ message })).toContain(text);
});
