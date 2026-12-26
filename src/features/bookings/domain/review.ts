import { BOOKING_STATUS_LABELS, type BookingStatus } from "./booking";

/** The customer labels speak to the customer, so the admin needs another one here. */
export const REVIEW_STATUS_LABELS = { ...BOOKING_STATUS_LABELS, no_show: "El cliente no vino" };

export const REVIEW_VIEWS = [
  { id: "pending", label: "Pendientes" },
  { id: "upcoming", label: "Confirmados" },
  { id: "history", label: "Historial" },
] as const;
export type ReviewView = (typeof REVIEW_VIEWS)[number]["id"];

type Param = string | string[] | undefined;

export function parseView(value: Param): ReviewView {
  return REVIEW_VIEWS.find((view) => view.id === value)?.id ?? "pending";
}

export function parsePage(value: Param) {
  return typeof value === "string" && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
}

export type ReviewStatus = Exclude<BookingStatus, "pending">;

type Action = {
  label: string;
  /** What the admin accepts before a change that cannot be undone. */
  warning?: string;
  done: string;
};

export const REVIEW_ACTIONS: Record<ReviewStatus, Action> = {
  confirmed: {
    label: "Confirmar",
    done: "Confirmamos el turno. Los puntos que suma ya están en la cuenta del cliente.",
  },
  rejected: {
    label: "Rechazar",
    warning:
      "El cliente va a ver el turno como rechazado, con el motivo, y no suma puntos. Se devuelven los canjeados para él. Si lo pagó con su saldo, vuelve a quedar a su favor.",
    done: "Rechazamos el turno.",
  },
  cancelled: {
    label: "Cancelar",
    warning:
      "Se quitan los puntos que sumó este turno y se devuelven los canjeados para él. Si no le alcanzan los puntos, se anulan los códigos que no usó. Si el pago ya estaba confirmado, o usó su saldo, queda a favor del cliente.",
    done: "Cancelamos el turno.",
  },
  no_show: {
    label: "No vino",
    warning:
      "Se quitan los puntos que sumó este turno y se devuelven los canjeados para él. Si no le alcanzan los puntos, se anulan los códigos que no usó. El pago queda a favor del cliente.",
    done: "Marcamos que el cliente no vino.",
  },
};

/** The changes to offer. The database checks the status again. */
export function reviewOptions(
  booking: { status: BookingStatus; booking_date: string },
  today: string,
): ReviewStatus[] {
  if (booking.status === "pending") return ["confirmed", "rejected", "cancelled"];
  if (booking.status !== "confirmed") return [];
  // Nobody can miss a booking before its day.
  return booking.booking_date <= today ? ["cancelled", "no_show"] : ["cancelled"];
}

/** What an admin starts writing to a customer. `day` has its weekday, like "Jueves 24/12/2026". */
export function bookingMessage(service: string, day: string) {
  return `Hola, te escribimos de Weekend por tu turno del ${day.toLowerCase()} (${service}).`;
}

const MESSAGES: Record<string, string> = {
  invalid_status_change: "Este turno ya había cambiado. Actualizamos la lista: revisa su estado.",
  booking_not_found: "Ese turno ya no existe.",
};

/** Explains why the database refused to change a booking. */
export function reviewErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos cambiar el turno. Intenta de nuevo.";
}
