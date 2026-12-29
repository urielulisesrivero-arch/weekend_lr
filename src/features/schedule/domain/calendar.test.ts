import { expect, it } from "vitest";
import { groupByWeek, shortDay } from "./calendar";

it("starts each week on Monday, and fills the days that are not offered", () => {
  // 31/12/2026 is a Thursday.
  const days = ["2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"];
  expect(groupByWeek(days)).toEqual([
    [null, null, null, ...days.slice(0, 4)],
    ["2027-01-04", null, null, null, null, null, null],
  ]);
});

it("handles full weeks that start on Monday, and no days", () => {
  const week = ["04", "05", "06", "07", "08", "09", "10"].map((day) => `2027-01-${day}`);
  expect(groupByWeek(week)).toEqual([week]);
  expect(groupByWeek([])).toEqual([]);
});

it("names the month in the first day, and where it changes", () => {
  expect(shortDay("2026-12-28", true)).toBe("28 dic");
  expect(shortDay("2026-12-29", false)).toBe("29");
  expect(shortDay("2027-01-01", false)).toBe("1 ene");
});
