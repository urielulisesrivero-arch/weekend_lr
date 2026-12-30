import { describeBalance } from "@/features/payments/domain/balance";

const MESSAGES: Record<string, string> = {
  has_active_bookings:
    "Tiene un turno confirmado, o uno pendiente, quizás de un día que ya pasó. Resuélvelo en Turnos y después elimina sus datos. Si es una visita de hoy que cargaste aquí, espera hasta mañana.",
  user_is_admin: "Es una cuenta de admin, y solo se pueden eliminar los datos de los clientes.",
  user_not_found: "Esa cuenta ya no existe.",
};

/** Explains why the database refused to delete the data of a customer. */
export function eraseErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos eliminar los datos. Intenta de nuevo.";
}

/** What is lost with the account. The balance is in cents. */
export function eraseWarning(balance: number) {
  const lost = balance === 0 ? "" : `${describeBalance(balance)}, y ese saldo se pierde. `;
  return `${lost}Se borran su cuenta, sus puntos, las notas y sus comprobantes. Sus turnos quedan en el historial y en las estadísticas, sin su nombre.`;
}
