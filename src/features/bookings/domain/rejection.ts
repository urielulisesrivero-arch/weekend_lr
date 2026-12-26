import { z } from "zod";

/** The customer reads them as they are, so each one also says what to do next. */
export const REJECTION_REASONS = [
  "El comprobante no se lee. Vuelve a reservar y sube una imagen más clara.",
  "No llegó el dinero. Revisa la transferencia y escríbenos.",
  "El monto no es el del turno. Escríbenos para resolverlo.",
];

/** Chosen in place of a reason, to write another one. */
export const OTHER_REASON = "other";

/** The same limit as in the database. */
export const MAX_REASON_LENGTH = 300;

const reasonSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(1, "Elige o escribe el motivo del rechazo.")
      .max(MAX_REASON_LENGTH, `El motivo puede tener hasta ${MAX_REASON_LENGTH} caracteres.`),
  );

/** Reads the chosen reason, or the written one when none of the list was chosen. */
export function parseRejectionReason(fields: { reason: string; other_reason: string }) {
  const written = fields.reason === "" || fields.reason === OTHER_REASON;
  return reasonSchema.safeParse(written ? fields.other_reason : fields.reason);
}
