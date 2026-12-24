export const BIRTHDAY_DISCOUNT_PERCENT = 50;

const DAY_IN_MS = 86_400_000;
/** The birthday and the two following days. */
const DAYS_VALID = 3;

/** In milliseconds. People born on February 29 use February 28 in the other years. */
function birthdayIn(year: number, birthDate: string) {
  const [, month, day] = birthDate.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Date.UTC(year, month - 1, Math.min(day, lastDay));
}

/**
 * The year of the birthday whose discount covers this date, or null when none does.
 * Both dates are YYYY-MM-DD. `birthday_year` in the database must give the same result.
 */
export function birthdayYear(birthDate: string, date: string): number | null {
  const year = Number(date.slice(0, 4));
  // The days after a birthday in late December belong to the year before.
  const found = [year - 1, year].find((candidate) => {
    const days = (Date.parse(date) - birthdayIn(candidate, birthDate)) / DAY_IN_MS;
    return days >= 0 && days < DAYS_VALID;
  });
  return found ?? null;
}
