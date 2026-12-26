import { z } from "zod";

/** The code of the email that confirms an account. People may copy it with spaces. */
export const codeSchema = z
  .string()
  .transform((code) => code.replace(/\s/g, ""))
  .pipe(z.string().regex(/^[0-9]{6}$/, "Escribe los 6 números del código."));
