import { z } from "zod";
import { parsePesos } from "./price";

const MAX_PRICE_CENTS = 1_000_000_000;

export const serviceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Escribe el nombre del servicio.")
    .max(60, "El nombre es demasiado largo."),
  price: z.string().transform((value, context) => {
    const cents = parsePesos(value);
    if (cents && cents <= MAX_PRICE_CENTS) return cents;
    context.addIssue({
      code: "custom",
      message: "Escribe el precio en pesos, sin centavos. Ejemplo: 15.000.",
    });
    return z.NEVER;
  }),
  points: z
    .string()
    .trim()
    .regex(/^\d{1,5}$/, "Escribe los puntos con un número entero, desde 0.")
    .transform(Number),
});
