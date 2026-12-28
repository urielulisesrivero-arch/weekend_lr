import { z } from "zod";

/** Thursdays. `create_booking` has the same rule. */
export const givesDoublePoints = (date: string) => new Date(date).getUTCDay() === 4;

/** Rounds to whole pesos, the same way as `discounted_price` in the database. */
export function discountedPrice(cents: number, percent: number) {
  return Math.round((cents * (100 - percent)) / 10_000) * 100;
}

export const rewardSchema = z.object({
  points: z
    .string()
    .trim()
    .regex(/^0*[1-9]\d{0,4}$/, "Escribe los puntos con un número entero, desde 1.")
    .transform(Number),
  discount_percent: z
    .string()
    .trim()
    .regex(/^0*[1-9]\d?$/, "Escribe un porcentaje entero, de 1 a 99.")
    .transform(Number),
});
