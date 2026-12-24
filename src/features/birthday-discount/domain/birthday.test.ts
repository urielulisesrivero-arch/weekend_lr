import { expect, it } from "vitest";
import { birthdayYear } from "./birthday";

it.each([
  ["1990-05-27", "2027-05-26", null],
  ["1990-05-27", "2027-05-27", 2027],
  ["1990-05-27", "2027-05-29", 2027],
  ["1990-05-27", "2027-05-30", null],
  // Into the next month.
  ["1990-04-29", "2027-05-01", 2027],
  ["1990-04-29", "2027-05-02", null],
  // Into the next year: the discount still belongs to the birthday in December.
  ["1990-12-30", "2026-12-30", 2026],
  ["1990-12-30", "2027-01-01", 2026],
  ["1990-12-30", "2027-01-02", null],
  ["1990-12-31", "2027-01-02", 2026],
  ["1990-01-01", "2026-12-31", null],
  ["1990-01-01", "2027-01-01", 2027],
  // Born on February 29, in a leap year and in another year.
  ["2000-02-29", "2028-02-28", null],
  ["2000-02-29", "2028-02-29", 2028],
  ["2000-02-29", "2028-03-02", 2028],
  ["2000-02-29", "2028-03-03", null],
  ["2000-02-29", "2027-02-27", null],
  ["2000-02-29", "2027-02-28", 2027],
  ["2000-02-29", "2027-03-02", 2027],
  ["2000-02-29", "2027-03-03", null],
  // Born on February 28, before a leap day.
  ["1990-02-28", "2028-03-01", 2028],
  ["1990-02-28", "2028-03-02", null],
])("for a birthday on %s, %s belongs to %s", (birthDate, date, year) => {
  expect(birthdayYear(birthDate, date)).toBe(year);
});
