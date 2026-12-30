import { isActive, isUnpaid, type BookingPayment, type BookingStatus } from "./booking";

/** Whether the customer can still cancel, until the day before. The database checks it again. */
export function canCancel(booking: { status: BookingStatus; booking_date: string }, today: string) {
  return isActive(booking.status) && booking.booking_date > today;
}

/** What the customer accepts. Money that the shop already has stays in their favor. */
export function cancelWarning({
  status,
  paid_with_balance,
  pay_at_shop,
}: Omit<BookingPayment, "was_confirmed">) {
  if (isUnpaid({ status, pay_at_shop })) {
    return "Todavía no pagaste, así que no debes nada. Se devuelven los puntos que canjeaste para este turno.";
  }
  return status === "confirmed" || paid_with_balance
    ? "No se devuelve el dinero: el pago queda a tu favor para reservar otro día. Se quitan los puntos que sumó este turno y se devuelven los que canjeaste para él. Si después no te alcanzan los puntos, se anulan los códigos que todavía no usaste."
    : "Todavía no confirmamos tu pago. Si cancelas ahora, no se devuelve el dinero ni queda a tu favor. Si ya transferiste, espera a que lo confirmemos. Se devuelven los puntos que canjeaste para este turno.";
}

const MESSAGES: Record<string, string> = {
  invalid_status_change: "Este turno ya había cambiado. Actualizamos la lista: revisa su estado.",
  too_late_to_cancel:
    "Puedes cancelar hasta el día anterior al turno. Para cancelarlo hoy, escríbenos.",
  booking_not_found: "Ese turno ya no existe.",
};

/** Explains why the database refused to cancel a booking. */
export function cancelErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos cancelar el turno. Intenta de nuevo.";
}
