import { z } from "zod";
import { formatPesos, parsePesos } from "@/features/services/domain/price";

const MAX_AMOUNT_CENTS = 1_000_000_000;

/** What the note does to the balance of the customer. */
export const NOTE_KINDS = [
  { value: "in_favor", label: "Tiene plata a favor, o pagó lo que debía", sign: 1 },
  { value: "debt", label: "Debe plata, o usó su plata a favor", sign: -1 },
  { value: "text", label: "Solo una nota, sin plata", sign: 0 },
] as const;

export const noteSchema = z
  .object({
    kind: z.enum(
      NOTE_KINDS.map((item) => item.value),
      "Elige una opción.",
    ),
    amount: z.string(),
    note: z.string().trim().min(1, "Escribe la nota.").max(500, "La nota es demasiado larga."),
  })
  .transform(({ kind, amount, note }, context) => {
    const { sign } = NOTE_KINDS.find((item) => item.value === kind)!;
    if (sign === 0) {
      // An amount here would be lost, so the admin must choose what it means.
      if (!amount.trim()) return { note, amount_cents: 0 };
      context.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Borra el monto, o elige si es plata a favor o que debe.",
      });
      return z.NEVER;
    }
    const cents = parsePesos(amount);
    if (cents && cents <= MAX_AMOUNT_CENTS) return { note, amount_cents: sign * cents };
    context.addIssue({
      code: "custom",
      path: ["amount"],
      message: "Escribe el monto en pesos, sin centavos. Ejemplo: 5.000.",
    });
    return z.NEVER;
  });

/** For the admin. */
export function describeBalance(cents: number) {
  if (cents === 0) return "Sin saldo";
  return cents > 0
    ? `Tiene $${formatPesos(cents)} a favor`
    : `Debe $${formatPesos(Math.abs(cents))}`;
}

/**
 * What the customer still has to pay at the shop for a booking, in cents. `due` is what their money
 * in favor did not cover that day. A note or another payment may have covered a part since.
 */
export function amountToCollect(due: number, balance: number) {
  return Math.max(0, Math.min(due, -balance));
}

const COLLECT_ERRORS: Record<string, string> = {
  nothing_to_collect: "Este turno ya no tiene nada para cobrar. Revisa la lista actualizada.",
  amount_changed: "El saldo del cliente cambió. Revisa el monto nuevo antes de cobrar.",
  booking_not_found: "Ese turno ya no existe.",
};

/** Explains why the database did not record the payment of the difference. */
export function collectErrorMessage(error: { message: string }) {
  return COLLECT_ERRORS[error.message] ?? "No pudimos registrar el cobro. Intenta de nuevo.";
}

/** For the customer. */
export function describeMyBalance(cents: number) {
  return cents > 0
    ? `Tienes $${formatPesos(cents)} a favor.`
    : `Debes $${formatPesos(Math.abs(cents))}. Los pagas en la barbería.`;
}

/** What is left after paying a booking with the balance. */
export function describeRest(balance: number, price: number) {
  const rest = balance - price;
  if (rest === 0) return "No tienes que transferir nada.";
  return rest > 0
    ? `No tienes que transferir nada. Te quedan $${formatPesos(rest)} a favor.`
    : `No tienes que transferir ahora. Pagas los $${formatPesos(-rest)} que faltan en la barbería.`;
}
