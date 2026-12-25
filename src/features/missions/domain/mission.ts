import { z } from "zod";

export const PERIODS = ["day", "week", "month", "once"] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  day: "Se renueva cada día",
  week: "Se renueva cada semana",
  month: "Se renueva cada mes",
  once: "Una sola vez",
};

export const missionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la misión.")
    .max(80, "El nombre es demasiado largo."),
  goal: z
    .string()
    .trim()
    .regex(/^0*[1-9]\d?$/, "Escribe la cantidad de turnos, de 1 a 99.")
    .transform(Number),
  points: z
    .string()
    .trim()
    .regex(/^0*[1-9]\d{0,4}$/, "Escribe los puntos con un número entero, desde 1.")
    .transform(Number),
  period: z.enum(PERIODS, "Elige cada cuánto se renueva."),
});
