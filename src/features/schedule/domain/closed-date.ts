import { z } from "zod";

/** The current date in the shop, as YYYY-MM-DD. */
export function shopToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(now);
}

/** Shows YYYY-MM-DD as DD/MM/YYYY without shifting the day between time zones. */
export function formatDate(date: string) {
  return date.split("-").reverse().join("/");
}

export const futureDate = z.iso
  .date({ error: "Elige una fecha.", abort: true })
  .refine((date) => date >= shopToday(), "Elige una fecha que no haya pasado.");

export const closedDateSchema = z.object({
  closed_on: futureDate,
  reason: z.string().trim().max(80, "El motivo es demasiado largo."),
});
