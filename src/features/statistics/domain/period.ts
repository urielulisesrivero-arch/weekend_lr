import { z } from "zod";

/** Both days are included, as YYYY-MM-DD. */
export type Period = { from: string; to: string };

export const FIRST_DAY = "2020-01-01";

const dateSchema = z.iso.date().refine((date) => date >= FIRST_DAY);

/** Months outside 0 to 11 and days outside the month move to the nearest year or month. */
const day = (year: number, month: number, date: number) =>
  new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10);

export function presetPeriods(today: string) {
  const [year, month, date] = today.split("-").map(Number) as [number, number, number];
  return [
    { label: "Este mes", from: day(year, month - 1, 1), to: day(year, month, 0) },
    { label: "Últimos 7 días", from: day(year, month - 1, date - 6), to: today },
    { label: "Mes pasado", from: day(year, month - 2, 1), to: day(year, month - 1, 0) },
    { label: "Este año", from: day(year, 0, 1), to: day(year, 11, 31) },
  ] as const;
}

/** Reads the period from the address. Without two valid dates, it is the current month. */
export function parsePeriod(params: { from?: unknown; to?: unknown }, today: string): Period {
  const from = dateSchema.safeParse(params.from);
  const to = dateSchema.safeParse(params.to);
  if (!from.success || !to.success) {
    const [{ from, to }] = presetPeriods(today);
    return { from, to };
  }
  // The dates may come in the other order.
  return from.data <= to.data ? { from: from.data, to: to.data } : { from: to.data, to: from.data };
}
