import { expect, it } from "vitest";
import { canCancel, cancelErrorMessage, cancelWarning } from "./cancel";

const TODAY = "2026-12-24";

it.each([
  ["pending", "2026-12-25", true],
  ["confirmed", TODAY, false],
  ["confirmed", "2026-12-26", true],
  ["confirmed", "2026-12-23", false],
  ["rejected", "2026-12-26", false],
  ["cancelled", "2026-12-26", false],
  ["no_show", "2026-12-26", false],
] as const)("for a %s booking on %s, cancelling is %s", (status, booking_date, expected) => {
  expect(canCancel({ status, booking_date }, TODAY)).toBe(expected);
});

it("promises the payment only when the shop already has it", () => {
  const warning = (
    status: "pending" | "confirmed",
    paid_with_balance = false,
    pay_at_shop = false,
  ) => cancelWarning({ status, paid_with_balance, pay_at_shop });
  expect(warning("confirmed")).toContain("el pago queda a tu favor");
  expect(warning("pending", true)).toContain("el pago queda a tu favor");
  expect(warning("pending", false, true)).toContain("no debes nada");
  expect(warning("confirmed", false, true)).toContain("el pago queda a tu favor");
  expect(warning("pending")).toContain("ni queda a tu favor");
  expect(warning("confirmed")).toContain("se anulan los códigos que todavía no usaste");
});

it.each([
  ["invalid_status_change", "Este turno ya había cambiado"],
  ["too_late_to_cancel", "hasta el día anterior"],
  ["booking_not_found", "ya no existe"],
  ["anything else", "No pudimos cancelar"],
])("explains %s", (message, text) => {
  expect(cancelErrorMessage({ message })).toContain(text);
});
