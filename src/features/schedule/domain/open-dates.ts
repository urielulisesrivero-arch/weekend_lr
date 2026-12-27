import { shopToday } from "./closed-date";
import { describeShiftsInSentence, formatDay, type Hours, type OpeningDay } from "./opening-day";
import type { SpecialDate } from "./special-date";

export type OpenDate = {
  date: string;
  label: string;
  /** For example "de 10:30 a 13:30". */
  hours: string;
};

/** Counting today. `create_booking` has the same number, and a test compares them. */
export const DAYS_AHEAD = 30;
const DAY_IN_MS = 86_400_000;

/** The current time in the shop, as HH:MM:SS. */
function shopTime(now: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Buenos_Aires",
    timeStyle: "medium",
  }).format(now);
}

/** The hours of a date, or undefined when the shop is closed. A closed date wins over a special one. */
export function hoursOn(
  date: string,
  days: OpeningDay[],
  closedDates: string[],
  specialDates: SpecialDate[],
): Hours | undefined {
  if (closedDates.includes(date)) return undefined;
  const weekday = new Date(date).getUTCDay();
  return (
    specialDates.find((item) => item.special_on === date) ??
    days.find((item) => item.weekday === weekday && item.open)
  );
}

/** The days a customer can book, starting today. The database checks the chosen day again. */
export function listOpenDates(
  days: OpeningDay[],
  closedDates: string[],
  specialDates: SpecialDate[],
  now = new Date(),
): OpenDate[] {
  const today = shopToday(now);
  const time = shopTime(now);
  return Array.from({ length: DAYS_AHEAD }, (_, index) =>
    new Date(Date.parse(today) + index * DAY_IN_MS).toISOString().slice(0, 10),
  ).flatMap((date) => {
    const hours = hoursOn(date, days, closedDates, specialDates);
    if (!hours) return [];
    const closes = hours.second_closes ?? hours.first_closes ?? "";
    if (date === today && closes <= time) return [];
    return [{ date, label: formatDay(date), hours: describeShiftsInSentence(hours) }];
  });
}
