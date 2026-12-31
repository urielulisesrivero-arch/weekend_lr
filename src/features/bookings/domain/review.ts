import { formatPesos } from "@/features/services/domain/price";
import { describeStatus, isUnpaid, type BookingPayment, type BookingStatus } from "./booking";

/** The status as an admin reads it. The one of a missed booking speaks to the customer. */
export function describeStatusToAdmin(booking: Parameters<typeof describeStatus>[0]) {
  if (booking.status === "no_show") return "El cliente no vino";
  return isUnpaid(booking) ? "Paga en el local" : describeStatus(booking);
}

export const REVIEW_VIEWS = [
  { id: "pending", label: "Pendientes" },
  { id: "upcoming", label: "Próximos" },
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

/** The same changes for a booking that nobody paid yet, so no money or points go back. */
const UNPAID_ACTIONS: Partial<Record<ReviewStatus, Partial<Action>>> = {
  confirmed: {
    warning: "Confirma solo si ya pagó en el local. Se suman los puntos de este turno a su cuenta.",
  },
  cancelled: {
    warning:
      "Todavía no pagó, así que no debe nada ni le queda plata a favor. Se devuelven los puntos canjeados para este turno.",
  },
  no_show: {
    warning:
      "No pagó, así que no suma puntos, no debe nada y no le queda plata a favor. Se devuelven los puntos canjeados para este turno.",
  },
};

/** The label and the warning of a change. */
export function reviewAction(
  status: ReviewStatus,
  booking: Pick<BookingPayment, "status" | "pay_at_shop"> & { price_cents: number },
): Action {
  const action = REVIEW_ACTIONS[status];
  if (!isUnpaid(booking)) return action;
  return {
    ...action,
    ...UNPAID_ACTIONS[status],
    ...(status === "confirmed" && { label: `Cobré $${formatPesos(booking.price_cents)}` }),
  };
}

/** The changes to offer. The database checks the status again. */
export function reviewOptions(
  booking: Pick<BookingPayment, "status" | "pay_at_shop"> & { booking_date: string },
  today: string,
): ReviewStatus[] {
  if (isUnpaid(booking)) {
    return booking.booking_date <= today
      ? ["confirmed", "no_show", "cancelled"]
      : ["confirmed", "cancelled"];
  }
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
    pay_at_shop,
    booking_date,
  }: Omit<BookingPayment, "was_confirmed"> & { booking_date: string },
  today: string,
): { title: string; advice: string; late: boolean } | undefined {
  if (status !== "pending") return undefined;
  if (pay_at_shop) {
    return booking_date < today
      ? {
          late: true,
          title: "Su día ya pasó.",
          advice: 'Si vino y pagó, márcalo como cobrado. Si no vino, marca "No vino".',
        }
      : undefined;
  }
  if (booking_date < today) {
    return {
      late: true,
      title: "Su día ya pasó.",
      advice: paid_with_balance
        ? "Si vino, confírmalo. Si no vino, pásalo a otro día. También puedes cancelarlo: la plata vuelve a su saldo."
        : "Si recibiste el pago y vino, confírmalo. Si pagó y no vino, acuerda otro día con el cliente y pásalo. Si no recibiste el pago, recházalo.",
    };
  }
  if (booking_date === today) {
    return {
      late: false,
      title: "Es hoy.",
      advice: "Respóndele antes de que venga. Si pagó y hoy ya no puede venir, pásalo a otro día.",
    };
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
