import { expect, it } from "vitest";
import {
  describeMove,
  MAX_MOVES,
  moveErrorMessage,
  pointsOn,
  whyNotMovable,
  type MovableBooking,
} from "./move";

const TODAY = "2026-12-22";
const THURSDAY = "2026-12-24";
const FRIDAY = "2026-12-25";
const SATURDAY = "2026-12-26";

const booking: MovableBooking = {
  status: "confirmed",
  booking_date: FRIDAY,
  points: 100,
  moves: 0,
  birthday_year: null,
};
const describe = (changes: Partial<MovableBooking>, date: string) =>
  describeMove({ ...booking, ...changes }, date, TODAY).join(" ");

it.each([
  ["pending", FRIDAY, 0, undefined],
  ["confirmed", FRIDAY, MAX_MOVES - 1, undefined],
  ["confirmed", FRIDAY, MAX_MOVES, "too_many_moves"],
  ["confirmed", TODAY, 0, "too_late_to_move"],
  ["pending", "2026-12-21", 0, "too_late_to_move"],
  ["cancelled", FRIDAY, 0, "invalid_status_change"],
  ["rejected", FRIDAY, 0, "invalid_status_change"],
  ["no_show", FRIDAY, 0, "invalid_status_change"],
] as const)("for a %s booking on %s moved %i times: %s", (status, booking_date, moves, reason) => {
  expect(whyNotMovable({ status, booking_date, moves }, TODAY)).toBe(reason);
});

it("doubles the points only on Thursdays", () => {
  expect(pointsOn(booking, THURSDAY)).toBe(200);
  expect(pointsOn(booking, SATURDAY)).toBe(100);
  const thursday = { ...booking, booking_date: THURSDAY, points: 200 };
  expect(pointsOn(thursday, FRIDAY)).toBe(100);
  expect(pointsOn(thursday, "2026-12-31")).toBe(200);
});

it("says how the points change", () => {
  expect(describe({}, THURSDAY)).toContain("Suma 200 puntos en lugar de 100");
  expect(describe({ booking_date: THURSDAY, points: 200 }, FRIDAY)).toContain(
    "Suma 100 puntos en lugar de 200",
  );
  expect(describe({}, SATURDAY)).not.toContain("en lugar de");
});

it("warns about missions and codes only when the points were already given", () => {
  expect(describe({}, SATURDAY)).toContain("Tus misiones");
  expect(describe({}, SATURDAY)).toContain("se anulan los códigos");
  expect(describe({ status: "pending" }, SATURDAY)).not.toMatch(/misiones|códigos/);
  // A service without points counts for the missions, and the birthday discount does not.
  expect(describe({ points: 0 }, SATURDAY)).toMatch(/misiones.*códigos/);
  expect(describe({ points: 0, birthday_year: 2026 }, SATURDAY)).not.toMatch(/misiones|códigos/);
  // The points of the companions can still change.
  const family = { booking_date: THURSDAY, points: 200, birthday_year: 2026 };
  expect(describe(family, FRIDAY)).toContain("se anulan los códigos");
  expect(describe(family, FRIDAY)).not.toContain("misiones");
});

it("says how many changes are left, and when there is no way back", () => {
  expect(describe({}, SATURDAY)).toContain("te quedan 2 cambios");
  expect(describe({ moves: 1 }, SATURDAY)).toContain("te queda 1 cambio de día");
  expect(describe({ moves: 2 }, SATURDAY)).toContain("Es el último cambio");
  expect(describe({}, TODAY)).toContain("Es hoy");
  expect(describe({}, TODAY)).not.toContain("te quedan");
});

it.each([
  ["too_many_moves", "3 veces"],
  ["too_late_to_move", "hasta el día anterior"],
  ["day_closed", "ya no está disponible"],
  ["birthday_not_available", "descuento de cumpleaños"],
  ["anything else", "No pudimos cambiar"],
])("explains %s", (message, text) => {
  expect(moveErrorMessage({ message })).toContain(text);
});
