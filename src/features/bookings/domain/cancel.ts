import { isActive, type BookingStatus } from "./booking";

/** Whether the customer can still cancel. The database checks it again. */
export function canCancel(booking: { status: BookingStatus; booking_date: string }, today: string) {
  return isActive(booking.status) && booking.booking_date >= today;
}

/** What the customer accepts. Only a payment that an admin confirmed stays in their favor. */
export function cancelWarning(status: BookingStatus) {
  return status === "confirmed"
    ? "No se devuelve el dinero: el pago queda a tu favor para reservar otro día. Se quitan los puntos que sumó este turno y se devuelven los que canjeaste para él."
    : "Todavía no confirmamos tu pago. Si cancelas ahora, no se devuelve el dinero ni queda a tu favor. Si ya transferiste, espera a que lo confirmemos. Se devuelven los puntos que canjeaste para este turno.";
}

const MESSAGES: Record<string, string> = {
  invalid_status_change: "Este turno ya había cambiado. Actualizamos la lista: revisa su estado.",
  booking_in_the_past: "El día de este turno ya pasó, así que no se puede cancelar.",
  booking_not_found: "Ese turno ya no existe.",
};

/** Explains why the database refused to cancel a booking. */
export function cancelErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos cancelar el turno. Intenta de nuevo.";
}
