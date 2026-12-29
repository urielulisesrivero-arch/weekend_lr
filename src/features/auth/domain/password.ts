import { z } from "zod";
import { isCommonPassword } from "./common-password";

/** Supabase rejects passwords of more than 72 bytes. Letters such as ñ or á use two. */
const MAX_BYTES = 72;

const BETTER = "Prueba con tres o cuatro palabras que no tengan que ver contigo.";

export const PASSWORD_FROM_EMAIL = `La contraseña no puede ser tu correo. ${BETTER}`;

/** Each rule stops the next ones, so a person reads one reason. */
export const passwordSchema = z
  .string()
  .min(8, { error: "La contraseña debe tener al menos 8 caracteres.", abort: true })
  .refine((password) => new TextEncoder().encode(password).length <= MAX_BYTES, {
    error: "La contraseña es demasiado larga.",
    abort: true,
  })
  .refine(
    (password) => !isCommonPassword(password),
    `Es una contraseña fácil de adivinar. ${BETTER}`,
  );
