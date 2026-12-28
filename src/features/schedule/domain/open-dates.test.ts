import { describe, expect, it } from "vitest";
import { hoursOn, listClosedDays, listNewlyClosedDays, listOpenDates } from "./open-dates";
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
  listOpenDates(days, closed, [], now).map(({ date }) => date);

it("lists only the open days of the next 30 days, with their hours", () => {
  expect(listOpenDates(days, [], [], at("09:00")).slice(0, 2)).toEqual([
    {
      date: "2026-12-24",
      label: "Jueves 24/12/2026",
      hours: "de 10:30 a 13:30 y de 17:00 a 22:00",
    },
    { date: "2026-12-25", label: "Viernes 25/12/2026", hours: "de 10:30 a 13:30" },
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

it("finds the hours of any date, also after the ones that can be booked", () => {
  // A Thursday and a Saturday.
  expect(hoursOn("2027-03-04", days, [], [])).toMatchObject({ first_opens: "10:30:00" });
  expect(hoursOn("2027-03-06", days, [], [])).toBeUndefined();
  expect(hoursOn("2027-03-04", days, ["2027-03-04"], [])).toBeUndefined();
});

describe("special dates", () => {
  // 27/12/2026 is a Sunday, when the shop is closed.
  const hours = { ...closedDay, first_opens: "10:00:00", first_closes: "13:00:00" };
  const sunday = { ...hours, special_on: "2026-12-27" };

  it("opens only that date, with its own hours", () => {
    const list = listOpenDates(days, [], [sunday], at("09:00"));
    expect(list.filter(({ label }) => label.startsWith("Domingo"))).toEqual([
      { date: "2026-12-27", label: "Domingo 27/12/2026", hours: "de 10:00 a 13:00" },
    ]);
  });

  it("replaces the usual hours, also to know when today ends", () => {
    const today = { ...hours, special_on: "2026-12-24" };
    const first = (time: string) => listOpenDates(days, [], [today], at(time))[0];
    expect(first("12:59")).toMatchObject({ date: "2026-12-24", hours: "de 10:00 a 13:00" });
    expect(first("13:00")).toMatchObject({ date: "2026-12-25" });
  });

  it("stays closed when that date is also closed", () => {
    const list = listOpenDates(days, ["2026-12-27"], [sunday], at("09:00"));
    expect(list.map(({ date }) => date)).not.toContain("2026-12-27");
  });
});

describe("the closed days of the next 30 days", () => {
  const hours = { ...closedDay, first_opens: "10:00:00", first_closes: "13:00:00" };
  const sunday = { ...hours, special_on: "2026-12-27" };
  const usual = { days, closedDates: [], specialDates: [sunday] };
  const newlyClosed = (after: object, time = "09:00") =>
    listNewlyClosedDays(usual, { ...usual, ...after }, at(time));

  it("has the days without hours, and not the ones that already ended", () => {
    const closed = listClosedDays(usual, at("23:00"));
    expect(closed).toHaveLength(30 - 11);
    expect(closed).not.toContain("2026-12-24");
    expect(closed).not.toContain("2026-12-27");
    expect(closed).toContain("2026-12-26");
  });

  it("finds what changes when an admin closes something", () => {
    expect(newlyClosed({ closedDates: ["2026-12-25"] })).toEqual(["2026-12-25"]);
    expect(newlyClosed({ closedDates: ["2026-12-26"] })).toEqual([]);
    expect(newlyClosed({ specialDates: [] })).toEqual(["2026-12-27"]);
    const withoutFriday = days.map((day) => ({ ...day, open: day.open && day.weekday !== 5 }));
    expect(newlyClosed({ days: withoutFriday })).toEqual([
      "2026-12-25",
      "2027-01-01",
      "2027-01-08",
      "2027-01-15",
      "2027-01-22",
    ]);
  });

  it("leaves out today when it already ended, because those customers already came", () => {
    const closedDates = ["2026-12-24"];
    expect(newlyClosed({ closedDates }, "21:59")).toEqual(closedDates);
    expect(newlyClosed({ closedDates }, "22:00")).toEqual([]);
  });
});
