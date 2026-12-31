export type RedemptionStatus = "active" | "used" | "refunded";
export type MovementKind =
  | "booking_earned"
  | "booking_reversed"
  | "booking_moved"
  | "redeemed"
  | "redemption_refunded"
  | "mission_earned"
  | "mission_reversed";

export const REDEMPTION_STATUS_LABELS: Record<RedemptionStatus, string> = {
  active: "Listo para usar",
  used: "Usado",
  refunded: "Anulado: te devolvimos los puntos",
};

export const MOVEMENT_LABELS: Record<MovementKind, string> = {
  booking_earned: "Turno confirmado",
  booking_reversed: "Turno cancelado o al que no asististe",
  booking_moved: "Cambio de día de un turno",
  redeemed: "Canje de un descuento",
  redemption_refunded: "Devolución de un canje",
  mission_earned: "Misión cumplida",
  mission_reversed: "Misión que ya no está cumplida",
};

const MESSAGES: Record<string, string> = {
  reward_changed: "Ese beneficio cambió. Mira los valores nuevos antes de canjear.",
  not_enough_points: "No te alcanzan los puntos para ese beneficio.",
};

/** Explains why the database refused to redeem points. */
export function redeemErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos canjear los puntos. Intenta de nuevo.";
}
