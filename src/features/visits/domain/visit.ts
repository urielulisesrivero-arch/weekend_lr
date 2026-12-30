import { z } from "zod";
import { BIRTHDAY_DISCOUNT_PERCENT } from "@/features/birthday-discount/domain/birthday";
import { describeBalance } from "@/features/payments/domain/balance";
import { discountedPrice, givesDoublePoints } from "@/features/points/domain/reward";

/** Chosen in place of a reward. It cannot be one, because those have a UUID. */
export const BIRTHDAY = "birthday";

type Service = { price_cents: number; points: number };
export type VisitReward = { id: string; points: number; discount_percent: number };

/** What the customer pays and gets. The database checks the price and works out the points again. */
export function visitTotal(
  service: Service,
  discount: VisitReward | typeof BIRTHDAY | null,
  today: string,
) {
  const birthday = discount === BIRTHDAY;
  const percent = birthday ? BIRTHDAY_DISCOUNT_PERCENT : (discount?.discount_percent ?? 0);
  return {
    price_cents: discountedPrice(service.price_cents, percent),
    points: birthday ? 0 : service.points * (givesDoublePoints(today) ? 2 : 1),
  };
}

/** For the admin, next to the total. A visit does not use the balance: a note does. */
export function balanceReminder(cents: number) {
  if (cents === 0) return null;
  const [use, change] = cents > 0 ? ["Si los usa", "réstalos"] : ["Si los paga ahora", "súmalos"];
  return `${describeBalance(cents)}. ${use}, ${change} después en “Agregar una nota”.`;
}

const number = z
  .string()
  .regex(/^\d{1,10}$/)
  .transform(Number);

export const visitSchema = z.object({
  service_id: z.guid(),
  /** The price that the admin saw. The database refuses the visit if it is not the current one. */
  price_cents: number,
  birthday: z.string().transform((value) => value === "true"),
  /** Empty without a reward. */
  reward_id: z.guid().or(z.literal("").transform(() => null)),
  reward_points: number.or(z.literal("").transform(() => null)),
  reward_percent: number.or(z.literal("").transform(() => null)),
});

const MESSAGES: Record<string, string> = {
  price_changed: "El precio cambió. Actualizamos la página: revisa el total.",
  service_not_available: "Ese servicio ya no está disponible. Elige otro.",
  reward_changed: "Ese beneficio cambió. Actualizamos la página: revisa el total.",
  not_enough_points: "No le alcanzan los puntos para ese descuento.",
  birthday_not_available:
    "Hoy no le corresponde el descuento de cumpleaños: ya lo usó este año, hoy figura cerrado en Días y horarios, o su fecha de nacimiento es otra.",
  visit_not_found: "Esa visita ya había cambiado. Actualizamos la página.",
};

/** Explains why the database refused to change the visits. */
export function visitErrorMessage(error: { message: string }) {
  return MESSAGES[error.message] ?? "No pudimos guardar el cambio. Intenta de nuevo.";
}
