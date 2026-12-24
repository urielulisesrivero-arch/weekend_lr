import { formatDate, shopToday } from "./closed-date";
import { describeHours, weekdayName, type OpeningDay } from "./opening-day";

export type OpenDate = { date: string; label: string; hours: string };

const DAYS_AHEAD = 30;
const DAY_IN_MS = 86_400_000;

/** The current time in the shop, as HH:MM:SS. */
function shopTime(now: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Buenos_Aires",
    timeStyle: "medium",
  }).format(now);
}

/** The days a customer can book, starting today. The database checks the chosen day again. */
export function listOpenDates(
  days: OpeningDay[],
  closedDates: string[],
  now = new Date(),
): OpenDate[] {
  const today = shopToday(now);
  const time = shopTime(now);
  return Array.from({ length: DAYS_AHEAD }, (_, index) => {
    const date = new Date(Date.parse(today) + index * DAY_IN_MS);
    return { date: date.toISOString().slice(0, 10), weekday: date.getUTCDay() };
  }).flatMap(({ date, weekday }) => {
    const day = days.find((item) => item.weekday === weekday);
    if (!day?.open || closedDates.includes(date)) return [];
    const closes = day.second_closes ?? day.first_closes ?? "";
    if (date === today && closes <= time) return [];
    const label = `${weekdayName(weekday)} ${formatDate(date)}`;
    return [{ date, label, hours: describeHours(day) }];
  });
}
