import { expect, it } from "vitest";
import { eraseErrorMessage, eraseWarning } from "./erase";

it("explains why the data was not deleted", () => {
  expect(eraseErrorMessage({ message: "has_active_bookings" })).toContain("Resuélvelo en Turnos");
  expect(eraseErrorMessage({ message: "user_is_admin" })).toContain("cuenta de admin");
  expect(eraseErrorMessage({ message: "other" })).toContain("Intenta de nuevo");
});

it("says how much money is lost with the account", () => {
  expect(eraseWarning(500_000)).toMatch(/^Tiene \$5\.000 a favor, y ese saldo se pierde\./);
  expect(eraseWarning(-200_000)).toMatch(/^Debe \$2\.000, y ese saldo se pierde\./);
  expect(eraseWarning(0)).not.toMatch(/saldo|\$/);
});
