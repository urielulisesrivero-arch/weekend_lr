import { z } from "zod";

export const PERIODS = ["day", "week", "month", "once"] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  day: "Se renueva cada día",
  week: "Se renueva cada semana",
  month: "Se renueva cada mes",
  once: "Una sola vez",
};

/** A mission that an admin approves by hand. */
export const missionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Escribe el nombre de la misión.")
    .max(80, "El nombre es demasiado largo."),
  points: z
    .string()
    .trim()
    .regex(/^0*[1-9]\d{0,4}$/, "Escribe los puntos con un número entero, desde 1.")
    .transform(Number),
  period: z.enum(PERIODS, "Elige cada cuánto se renueva."),
});

/** A mission that is met with paid bookings. */
export const bookingMissionSchema = missionSchema.extend({
  goal: z
    .string()
    .trim()
    .regex(/^0*[1-9]\d?$/, "Escribe la cantidad de turnos, de 1 a 99.")
    .transform(Number),
});

const MESSAGES: Record<string, string> = {
  mission_not_available: "Esa misión ya no está disponible.",
  mission_already_completed: "Ya cumpliste esa misión.",
  request_not_pending: "Ese pedido ya se había respondido. Actualizamos la lista.",
};

/** Explains why the database refused a request, or its review. */
export function requestErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos guardar la respuesta. Intenta de nuevo.";
}
