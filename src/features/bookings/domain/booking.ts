import { z } from "zod";

export type BookingStatus = "pending" | "confirmed" | "rejected" | "cancelled" | "no_show";

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Pendiente: falta que confirmemos el pago",
  confirmed: "Confirmado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
  no_show: "No asististe",
};

/** Whether the customer is still expected at the shop. */
export function isActive(status: BookingStatus) {
  return status === "pending" || status === "confirmed";
}

/** Chosen in place of a code. It cannot be one, because codes have five characters. */
export const BIRTHDAY = "birthday";

export const bookingSchema = z.object({
  service_id: z.guid("Elige un servicio."),
  date: z.iso.date("Elige un día."),
  receipt_path: z.string().min(1, "Sube el comprobante."),
  /** The price the customer saw. The database refuses the booking if it is not the current one. */
  price_cents: z
    .string()
    .regex(/^\d{1,10}$/, "Elige un servicio.")
    .transform(Number),
  /** A code, the birthday, or nothing. Only one fits, so discounts do not add up. */
  discount: z.string().transform((value) => ({
    code: value && value !== BIRTHDAY ? value : null,
    birthday: value === BIRTHDAY,
  })),
});

const DAY_NOT_AVAILABLE =
  "Ese día ya no está disponible. Elige otro. No hace falta volver a subir el comprobante.";

const MESSAGES: Record<string, string> = {
  day_closed: DAY_NOT_AVAILABLE,
  booking_in_the_past: DAY_NOT_AVAILABLE,
  service_not_available: "Ese servicio ya no está disponible. Elige otro.",
  price_changed:
    "El precio de este servicio cambió. Si ya transferiste, escríbenos antes de reservar o volver a transferir.",
  code_not_available:
    "Ese código de descuento ya no se puede usar. Si ya transferiste, escríbenos antes de reservar o volver a transferir.",
  birthday_not_available:
    "El descuento de cumpleaños no está disponible para ese día, o ya lo usaste. Si ya transferiste, escríbenos antes de reservar o volver a transferir.",
  receipt_required: "No encontramos el comprobante. Vuelve a subirlo.",
};

const UNIQUE_VIOLATION = "23505";

/** Explains why the database refused a booking. */
export function bookingErrorMessage(error: { message: string; code?: string }) {
  // The database explains the other unique value, the birthday, with its own message.
  if (error.code === UNIQUE_VIOLATION) return "Ese comprobante ya se usó en otro turno. Sube otro.";
  return MESSAGES[error.message] ?? "No pudimos reservar el turno. Intenta de nuevo.";
}
