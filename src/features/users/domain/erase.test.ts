import { expect, it } from "vitest";
import { eraseErrorMessage } from "./erase";

it("explains why the data was not deleted", () => {
  expect(eraseErrorMessage({ message: "has_active_bookings" })).toContain("Resuélvelo en Turnos");
  expect(eraseErrorMessage({ message: "user_is_admin" })).toContain("cuenta de admin");
  expect(eraseErrorMessage({ message: "other" })).toContain("Intenta de nuevo");
});
