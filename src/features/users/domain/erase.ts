const MESSAGES: Record<string, string> = {
  has_active_bookings:
    "Tiene un turno pendiente o confirmado. Resuélvelo en Turnos y después elimina sus datos.",
  user_is_admin: "Es una cuenta de admin, y solo se pueden eliminar los datos de los clientes.",
  user_not_found: "Esa cuenta ya no existe.",
};

/** Explains why the database refused to delete the data of a customer. */
export function eraseErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos eliminar los datos. Intenta de nuevo.";
}
