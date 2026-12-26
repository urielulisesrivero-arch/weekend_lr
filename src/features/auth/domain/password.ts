import { z } from "zod";

/** Supabase rejects passwords of more than 72 bytes. Letters such as ñ or á use two. */
const MAX_BYTES = 72;

export const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .refine(
    (password) => new TextEncoder().encode(password).length <= MAX_BYTES,
    "La contraseña es demasiado larga.",
  );
