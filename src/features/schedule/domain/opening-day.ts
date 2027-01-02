import { z } from "zod";
import { formatDate } from "./closed-date";

export type Hours = {
  first_opens: string | null;
  first_closes: string | null;
  second_opens: string | null;
  second_closes: string | null;
};

export type OpeningDay = Hours & { weekday: number; open: boolean };

const NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function weekdayName(weekday: number) {
  return NAMES[weekday] ?? "";
}

/** Shows YYYY-MM-DD with its weekday, for example Jueves 24/12/2026. */
export function formatDay(date: string) {
  return `${weekdayName(new Date(date).getUTCDay())} ${formatDate(date)}`;
}

/** Shows YYYY-MM-DD as people say it, for example Jueves 24 de diciembre. */
export function formatLongDay(date: string) {
  const day = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: "UTC" });
  return `${weekdayName(new Date(date).getUTCDay())} ${day.format(new Date(date))}`;
}

/** Orders the week from Monday to Sunday. */
export function fromMonday(days: OpeningDay[]) {
  const position = (day: OpeningDay) => (day.weekday + 6) % 7;
  return [...days].sort((a, b) => position(a) - position(b));
}

/** The database returns 10:30:00, and people read 10:30. */
export function shortTime(time: string | null) {
  return time?.slice(0, 5) ?? "";
}

export function describeShifts(hours: Hours) {
  const first = `${shortTime(hours.first_opens)} a ${shortTime(hours.first_closes)}`;
  if (!hours.second_opens) return first;
  return `${first} y ${shortTime(hours.second_opens)} a ${shortTime(hours.second_closes)}`;
}

/** The same, to go on after a verb: "atendemos de 10:30 a 13:30 y de 17:00 a 22:00". */
export function describeShiftsInSentence(hours: Hours) {
  return `de ${describeShifts(hours).replace(" y ", " y de ")}`;
}

export function describeHours(day: OpeningDay) {
  return day.open ? describeShifts(day) : "Cerrado";
}

const time = z
  .string()
  .regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Escribe una hora válida.")
  .transform((value) => value || null);

export const hoursShape = {
  first_opens: time,
  first_closes: time,
  second_opens: time,
  second_closes: time,
};

/** Checks that the shifts are complete and in order. */
export function checkHours(day: Hours & { open: boolean }, context: z.RefinementCtx) {
  const fail = (path: keyof typeof day, message: string) =>
    context.addIssue({ code: "custom", path: [path], message });
  const { first_opens, first_closes, second_opens, second_closes } = day;

  if (day.open && !first_opens) fail("first_opens", "Escribe a qué hora abre.");
  if (first_opens && !first_closes) fail("first_closes", "Escribe a qué hora cierra.");
  if (!first_opens && first_closes) fail("first_opens", "Escribe a qué hora abre.");
  if (first_opens && first_closes && first_closes <= first_opens) {
    fail("first_closes", "Debe cerrar después de abrir.");
  }
  if (second_opens && !second_closes) fail("second_closes", "Escribe a qué hora cierra.");
  if (!second_opens && second_closes) fail("second_opens", "Escribe a qué hora abre.");
  if (second_opens && !first_opens) {
    fail("second_opens", "Completa primero el primer horario.");
  }
  if (second_opens && first_closes && second_opens <= first_closes) {
    fail("second_opens", "Debe empezar después de que termine el primer horario.");
  }
  if (second_opens && second_closes && second_closes <= second_opens) {
    fail("second_closes", "Debe cerrar después de abrir.");
  }
}

export const openingDaySchema = z
  .object({ open: z.string().transform((value) => value === "on"), ...hoursShape })
  .superRefine(checkHours);
