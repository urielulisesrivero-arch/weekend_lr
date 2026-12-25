import type { RedemptionStatus } from "./points";

/** The code as it is saved, or null when it cannot be one. */
export function parseCode(value: string | string[] | undefined) {
  if (typeof value !== "string") return null;
  const code = value.replace(/\s/g, "").toUpperCase();
  return /^[A-Z0-9]{5}$/.test(code) ? code : null;
}

/** The customer labels speak to the customer, so the admin needs others. */
export const CODE_STATUS_LABELS: Record<RedemptionStatus, string> = {
  active: "Listo para usar",
  used: "Ya se usó",
  refunded: "Anulado: se devolvieron los puntos",
};

export type CodeChange = "use" | "refund";

export const CODE_CHANGES: Record<CodeChange, { label: string; warning: string }> = {
  use: {
    label: "Marcar como usado",
    warning: "Hazlo cuando apliques el descuento en la barbería. No se puede deshacer.",
  },
  refund: {
    label: "Devolver los puntos",
    warning: "El código deja de servir y el cliente recupera sus puntos. No se puede deshacer.",
  },
};

/** Explains why the database refused to change a code. */
export function codeErrorMessage(error: { message: string }) {
  return error.message === "redemption_not_active"
    ? "Ese código ya se había usado o anulado. Actualizamos los datos: revisa su estado."
    : "No pudimos cambiar el código. Intenta de nuevo.";
}
