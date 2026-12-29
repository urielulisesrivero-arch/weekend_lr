import { describeStatus, type BookingPayment, type BookingStatus } from "./booking";

/** The status as an admin reads it. The one of a missed booking speaks to the customer. */
export function describeStatusToAdmin(booking: Parameters<typeof describeStatus>[0]) {
  return booking.status === "no_show" ? "El cliente no vino" : describeStatus(booking);
}

export const REVIEW_VIEWS = [
  { id: "pending", label: "Pendientes" },
  { id: "upcoming", label: "Confirmados" },
  { id: "history", label: "Historial" },
] as const;
export type ReviewView = (typeof REVIEW_VIEWS)[number]["id"];

export function parseView(value: string | string[] | undefined): ReviewView {
  return REVIEW_VIEWS.find((view) => view.id === value)?.id ?? "pending";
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

const DAY_IN_MS = 86_400_000;

/** What to do with a pending booking whose day is close or already passed. */
export function describeUrgency(
  {
    status,
    paid_with_balance,
    booking_date,
  }: Pick<BookingPayment, "status" | "paid_with_balance"> & { booking_date: string },
  today: string,
): { title: string; advice: string; late: boolean } | undefined {
  if (status !== "pending") return undefined;
  if (booking_date < today) {
    return {
      late: true,
      title: "Su día ya pasó.",
      advice: paid_with_balance
        ? "Si vino, confírmalo. Si no vino, cancélalo: la plata vuelve a su saldo."
        : 'Si recibiste el pago, confírmalo. Si además no vino, búscalo después en Historial y marca "No vino": el pago queda a su favor. Si no lo recibiste, recházalo.',
    };
  }
  if (booking_date === today) {
    return { late: false, title: "Es hoy.", advice: "Respóndele antes de que venga." };
  }
  const tomorrow = new Date(Date.parse(today) + DAY_IN_MS).toISOString().slice(0, 10);
  return booking_date === tomorrow
    ? { late: false, title: "Es mañana.", advice: "Respóndele hoy, así sabe si puede venir." }
    : undefined;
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
