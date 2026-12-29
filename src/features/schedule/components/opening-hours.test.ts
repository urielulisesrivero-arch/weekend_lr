import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OpeningDay } from "../domain/opening-day";
import type { SpecialDate } from "../domain/special-date";
import { OpeningHours } from "./opening-hours";

const usual = {
  first_opens: "10:30:00",
  first_closes: "13:30:00",
  second_opens: null,
  second_closes: null,
};
const days: OpeningDay[] = [1, 2, 3].map((weekday) => ({ weekday, open: true, ...usual }));
// 29/12/2026 is a Tuesday.
const TODAY = "2026-12-29";
const special = { ...usual, first_opens: "16:00:00", first_closes: "20:00:00", special_on: TODAY };

beforeEach(() => vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00-03:00`) }));
afterEach(() => vi.useRealTimers());

/** The text of the line of each weekday. */
function readWeek(closed: string[], specialDates: SpecialDate[]) {
  const html = renderToStaticMarkup(
    createElement(OpeningHours, {
      days,
      closed: closed.map((closed_on) => ({ closed_on, reason: "" })),
      special: specialDates,
    }),
  );
  const lines = html
    .split("<li")
    .slice(1, days.length + 1)
    .map((item) => item.split("</li>")[0]!);
  return lines.map((line) => [...line.matchAll(/>([^<]+)/g)].map(([, text]) => text).join(""));
}

const week = (today: string) => [
  "Lunes 10:30 a 13:30",
  `Hoy (Martes) ${today}`,
  "Miércoles 10:30 a 13:30",
];

it("shows the usual hours today", () => {
  expect(readWeek([], [])).toEqual(week("10:30 a 13:30"));
});

it("says that the shop is closed when today is a closed date", () => {
  expect(readWeek([TODAY], [])).toEqual(week("Cerrado"));
});

it("shows the special hours of today", () => {
  expect(readWeek([], [special])).toEqual(week("16:00 a 20:00"));
});

it("stays closed when today is a special and a closed date", () => {
  expect(readWeek([TODAY], [special])).toEqual(week("Cerrado"));
});

it("keeps the usual hours of today when the other dates are the ones that change", () => {
  const next = "2027-01-05"; // Also a Tuesday.
  expect(readWeek([next], [])).toEqual(week("10:30 a 13:30"));
  expect(readWeek([], [{ ...special, special_on: next }])).toEqual(week("10:30 a 13:30"));
});
