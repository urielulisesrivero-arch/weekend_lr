import { describe, expect, it } from "vitest";
import { parsePeriod, presetPeriods } from "./period";

const THIS_MONTH = { from: "2026-12-01", to: "2026-12-31" };

describe("presetPeriods", () => {
  it.each([
    [
      "2026-12-24",
      ["2026-12-01", "2026-12-31"],
      ["2026-12-18", "2026-12-24"],
      ["2026-11-01", "2026-11-30"],
      ["2026-01-01", "2026-12-31"],
    ],
    // The previous month and week fall in another year.
    [
      "2027-01-03",
      ["2027-01-01", "2027-01-31"],
      ["2026-12-28", "2027-01-03"],
      ["2026-12-01", "2026-12-31"],
      ["2027-01-01", "2027-12-31"],
    ],
    // The last day of a month that is longer than the previous one, in a leap year.
    [
      "2028-03-31",
      ["2028-03-01", "2028-03-31"],
      ["2028-03-25", "2028-03-31"],
      ["2028-02-01", "2028-02-29"],
      ["2028-01-01", "2028-12-31"],
    ],
  ])("on %s", (today, ...expected) => {
    expect(presetPeriods(today).map(({ from, to }) => [from, to])).toEqual(expected);
  });
});

describe("parsePeriod", () => {
  const parse = (from?: unknown, to?: unknown) => parsePeriod({ from, to }, "2026-12-24");

  it("reads both dates, in any order", () => {
    const period = { from: "2026-10-05", to: "2026-11-02" };
    expect(parse("2026-10-05", "2026-11-02")).toEqual(period);
    expect(parse("2026-11-02", "2026-10-05")).toEqual(period);
  });

  it.each([
    [undefined, undefined],
    ["2026-10-05", undefined],
    ["", ""],
    ["2026-02-30", "2026-03-01"],
    ["0000-01-01", "2026-03-01"],
    [["2026-10-05", "2026-10-06"], "2026-11-02"],
  ])("shows the current month for %j and %j", (from, to) => {
    expect(parse(from, to)).toEqual(THIS_MONTH);
  });
});
