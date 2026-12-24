import { expect, it } from "vitest";
import { listOpenDates } from "./open-dates";
import type { OpeningDay } from "./opening-day";

const closedDay = {
  open: false,
  first_opens: null,
  first_closes: null,
  second_opens: null,
  second_closes: null,
};
const morning = { ...closedDay, open: true, first_opens: "10:30:00", first_closes: "13:30:00" };
const allDay = { ...morning, second_opens: "17:00:00", second_closes: "22:00:00" };

// Open on Thursday (both shifts) and Friday (morning only).
const days: OpeningDay[] = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  ...(weekday === 4 ? allDay : weekday === 5 ? morning : closedDay),
}));
// 24/12/2026 is a Thursday. The shop is three hours behind UTC.
const at = (time: string) => new Date(`2026-12-24T${time}:00-03:00`);
const dates = (now: Date, closed: string[] = []) =>
  listOpenDates(days, closed, now).map(({ date }) => date);

it("lists only the open days of the next 30 days, with their hours", () => {
  expect(listOpenDates(days, [], at("09:00")).slice(0, 2)).toEqual([
    { date: "2026-12-24", label: "Jueves 24/12/2026", hours: "10:30 a 13:30 y 17:00 a 22:00" },
    { date: "2026-12-25", label: "Viernes 25/12/2026", hours: "10:30 a 13:30" },
  ]);
  expect(dates(at("09:00"))).toHaveLength(10);
  expect(dates(at("09:00")).at(-1)).toBe("2027-01-22");
});

it("leaves out the closed dates", () => {
  expect(dates(at("09:00"), ["2026-12-25"]).slice(0, 2)).toEqual(["2026-12-24", "2026-12-31"]);
});

it("offers today until the shop closes for the day", () => {
  expect(dates(at("21:59"))[0]).toBe("2026-12-24");
  expect(dates(at("22:00"))[0]).toBe("2026-12-25");
});

it("uses the date of the shop, not the date in UTC", () => {
  expect(dates(new Date("2026-12-25T00:30:00Z"))[0]).toBe("2026-12-24");
});
