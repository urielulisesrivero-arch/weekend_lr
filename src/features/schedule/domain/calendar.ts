/** Splits days in a row into weeks from Monday to Sunday. The days outside of them are null. */
export function groupByWeek(days: string[]): (string | null)[][] {
  const [first] = days;
  if (!first) return [];
  const cells = [...Array<null>((new Date(first).getUTCDay() + 6) % 7).fill(null), ...days];
  const weeks: (string | null)[][] = [];
  for (let start = 0; start < cells.length; start += 7) {
    const week = cells.slice(start, start + 7);
    weeks.push([...week, ...Array<null>(7 - week.length).fill(null)]);
  }
  return weeks;
}

/** What a cell shows: only the number, and also the month in the first one of each month. */
export function shortDay(date: string, isFirst: boolean) {
  const day = Number(date.slice(8));
  if (!isFirst && day !== 1) return `${day}`;
  return `${day} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}

const MONTHS = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");
