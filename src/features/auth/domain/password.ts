import { z } from "zod";
import { isCommonPassword } from "./common-password";

const MIN_LENGTH = 8;

/** Supabase rejects passwords of more than 72 bytes. Letters such as ñ or á use two. */
const MAX_BYTES = 72;

const BETTER = "Prueba con tres o cuatro palabras que no tengan que ver contigo.";

export const PASSWORD_FROM_EMAIL = `La contraseña no puede ser tu correo. ${BETTER}`;

export const passwordSchema = z
  .string()
  .min(MIN_LENGTH, "La contraseña debe tener al menos 8 caracteres.")
  .refine(
    (password) => new TextEncoder().encode(password).length <= MAX_BYTES,
    "La contraseña es demasiado larga.",
  )
  .refine(
    // A short one already has its own message.
    (password) => password.length < MIN_LENGTH || !isCommonPassword(password),
    `Es una de las contraseñas más usadas. ${BETTER}`,
  );
