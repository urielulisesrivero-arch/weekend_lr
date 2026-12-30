import { z } from "zod";

export type BookingStatus = "pending" | "confirmed" | "rejected" | "cancelled" | "no_show";

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Pendiente: falta que confirmemos el pago",
  confirmed: "Confirmado",
  rejected: "Rechazado",
  cancelled: "Cancelado",
  no_show: "No asististe",
};

/** The payment of the booking, without the rest of its data. */
export type BookingPayment = {
  status: BookingStatus;
  /** Whether the payment was confirmed at some point, even if the booking changed later. */
  was_confirmed: boolean;
  /** Paid with money that the customer had in favor, so there is no receipt. */
  paid_with_balance: boolean;
  /** Booked without a transfer. It is paid once an admin records it, which confirms the booking. */
  pay_at_shop: boolean;
};

/** Whether the customer still has to pay the whole booking at the shop. */
export function isUnpaid({ status, pay_at_shop }: Pick<BookingPayment, "status" | "pay_at_shop">) {
  return status === "pending" && pay_at_shop;
}

/** The status as the customer reads it. A booking paid with the balance has no payment to confirm. */
export function describeStatus({
  status,
  paid_with_balance,
  pay_at_shop,
}: Omit<BookingPayment, "was_confirmed">) {
  if (isUnpaid({ status, pay_at_shop })) return "Reservado: pagas en el local";
  return status === "pending" && paid_with_balance
    ? "Pendiente: falta que lo confirmemos"
    : STATUS_LABELS[status];
}

/** Whether the payment went to the balance of the customer. The database moves the money. */
export function isPaymentInFavor({
  status,
  was_confirmed,
  paid_with_balance,
  pay_at_shop,
}: BookingPayment) {
  if (status === "no_show") return was_confirmed || !pay_at_shop;
  if (paid_with_balance) return status === "cancelled" || status === "rejected";
  return status === "cancelled" && was_confirmed;
}

/** Whether the customer is still expected at the shop. */
export function isActive(status: BookingStatus) {
  return status === "pending" || status === "confirmed";
}

/** What the customer has to do about a booking whose day came. Empty when there is nothing to do. */
export function describeDay(
  {
    status,
    pay_at_shop,
    booking_date,
  }: Pick<BookingPayment, "status" | "pay_at_shop"> & { booking_date: string },
  today: string,
) {
  if (isUnpaid({ status, pay_at_shop }) && booking_date <= today) {
    return booking_date < today
      ? "Ese día ya pasó y no registramos tu pago. Si viniste, escríbenos."
      : "Es hoy: para cancelarlo, escríbenos.";
  }
  if (status === "pending" && booking_date < today) {
    return "Ese día ya pasó y no llegamos a confirmarlo. Escríbenos para resolverlo.";
  }
  if (!isActive(status) || booking_date !== today) return "";
  return status === "pending"
    ? "Es hoy y todavía no lo confirmamos. Escríbenos antes de venir, o si quieres cancelarlo."
    : "Es hoy: para cancelarlo, escríbenos.";
}

/**
 * How many pending bookings from today on a customer can have, enough to book for a family. A
 * trigger has the same number.
 */
export const MAX_PENDING = 5;

/** Said before booking, with the bookings, and in the reminder. */
export const SHOP_PAYMENT_NOTICE =
  "Los turnos pagados por transferencia tienen prioridad. Si pagas en el local, puede que tengas que esperar más.";

/** Who comes besides the customer, with the service of each one. */
export type BookedServices = {
  services: { name: string };
  booking_companions: { services: { name: string } }[];
};

/** Like "Corte", or "2 personas: Corte y barba, Corte". The one of the customer goes first. */
export function describeServices(names: string[]) {
  return names.length > 1 ? `${names.length} personas: ${names.join(", ")}` : names.join();
}

/** The services of everyone in a booking. */
export const describeBooked = ({ services, booking_companions }: BookedServices) =>
  describeServices([services.name, ...booking_companions.map((item) => item.services.name)]);

/** How many people fit in one booking, with the customer. `create_booking` has the same limit. */
export const MAX_PEOPLE = 5;

const list = new Intl.ListFormat("es");

/** Tells the customer what they still have to choose or upload. Empty when nothing is missing. */
export function describeMissing(ready: {
  service: boolean;
  companions: boolean;
  day: boolean;
  payment: boolean;
}) {
  const missing = [
    ...(ready.service ? [] : ["el servicio"]),
    ...(ready.companions ? [] : ["el servicio de cada persona"]),
    ...(ready.day ? [] : ["el día"]),
    ...(ready.payment ? [] : ["el comprobante"]),
  ];
  return missing.length > 0 ? `Para reservar falta: ${list.format(missing)}.` : "";
}

/** Chosen in place of a code. It cannot be one, because codes have five characters. */
export const BIRTHDAY = "birthday";

const TOO_MANY_PEOPLE = `Un turno puede ser para ${MAX_PEOPLE} personas como máximo.`;

export const bookingSchema = z
  .object({
    /**
     * The money in favor that the customer saw, to pay with it. Empty when they pay with a transfer.
     * The database refuses the booking if it is not the current one.
     */
    balance_cents: z
      .string()
      .regex(/^\d{0,12}$/)
      .transform((value) => (value ? Number(value) : null)),
    service_id: z.guid("Elige un servicio."),
    companion_service_ids: z
      .array(z.guid("Elige el servicio de cada persona."))
      .max(MAX_PEOPLE - 1, TOO_MANY_PEOPLE),
    date: z.iso.date("Elige un día."),
    receipt_path: z.string(),
    /** Whether the customer pays at the shop instead of now. */
    pay_at_shop: z.string().transform((value) => value === "true"),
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
  })
  .refine(
    (booking) =>
      booking.balance_cents !== null || booking.pay_at_shop || booking.receipt_path !== "",
    { path: ["receipt_path"], message: "Sube el comprobante." },
  );

const DAY_NOT_AVAILABLE =
  "Ese día ya no está disponible. Elige otro. Si ya subiste el comprobante, no hace falta volver a subirlo.";

const MESSAGES: Record<string, string> = {
  day_closed: DAY_NOT_AVAILABLE,
  booking_in_the_past: DAY_NOT_AVAILABLE,
  booking_too_far: DAY_NOT_AVAILABLE,
  too_many_people: TOO_MANY_PEOPLE,
  service_not_available: "Ese servicio ya no está disponible. Elige otro.",
  price_changed:
    "El precio de este servicio cambió. Si ya transferiste, escríbenos antes de reservar o volver a transferir.",
  code_not_available:
    "Ese código de descuento ya no se puede usar. Si ya transferiste, escríbenos antes de reservar o volver a transferir.",
  birthday_not_available:
    "El descuento de cumpleaños no está disponible para ese día, o ya lo usaste. Si ya transferiste, escríbenos antes de reservar o volver a transferir.",
  balance_not_available: "Ya no tienes plata a favor. Transfiere el total y sube el comprobante.",
  balance_changed: "Tu plata a favor cambió. Revisa cuánto te queda y vuelve a reservar.",
  too_many_pending: `Ya tienes ${MAX_PENDING} turnos pendientes, que es el máximo. Podrás reservar otro cuando confirmemos alguno. Si ya transferiste, escríbenos.`,
  unpaid_booking_pending:
    "Ya tienes un turno para pagar en el local. Para reservar otro, paga este por transferencia.",
  receipt_required: "No encontramos el comprobante. Vuelve a subirlo.",
};

const UNIQUE_VIOLATION = "23505";

/** Explains why the database refused a booking. */
export function bookingErrorMessage(error: { message: string; code?: string }) {
  // The database explains the other unique value, the birthday, with its own message.
  if (error.code === UNIQUE_VIOLATION) return "Ese comprobante ya se usó en otro turno. Sube otro.";
  return MESSAGES[error.message] ?? "No pudimos reservar el turno. Intenta de nuevo.";
}
