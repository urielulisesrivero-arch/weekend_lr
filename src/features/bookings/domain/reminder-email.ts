import { formatPesos } from "@/features/services/domain/price";
import { formatDay } from "@/features/schedule/domain/opening-day";
import { SHOP_ADDRESS } from "@/features/settings/domain/place";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";
import { describeServices, SHOP_PAYMENT_NOTICE } from "./booking";
import { MAX_MOVES } from "./move";

export type Reminder = {
  full_name: string;
  service_name: string;
  companion_services: string[];
  has_birthday_discount: boolean;
  /** What the customer pays at the shop. Null when it is already paid. */
  pay_at_shop_cents: number | null;
};

/** The email of the day before a booking. The hours are for example "de 10:30 a 13:30". */
export function writeReminderEmail(
  {
    full_name,
    service_name,
    companion_services,
    has_birthday_discount,
    pay_at_shop_cents,
  }: Reminder,
  date: string,
  hours: string,
  siteUrl: string,
) {
  const day = formatDay(date).toLowerCase();
  const [name = ""] = full_name.trim().split(/\s+/);
  const lines = [
    `Hola, ${name}:`,
    `Te recordamos que tu turno es mañana, ${day} (${describeServices([service_name, ...companion_services])}).`,
    `Atendemos ${hours}. Te esperamos en ${SHOP_ADDRESS}.`,
    ...(has_birthday_discount ? ["Tiene el descuento de cumpleaños: trae tu DNI físico."] : []),
    ...(pay_at_shop_cents === null
      ? []
      : [`Pagas $${formatPesos(pay_at_shop_cents)} en el local. ${SHOP_PAYMENT_NOTICE}`]),
    `Si no puedes venir, hoy es el último día para cancelarlo en "Mis turnos".${
      pay_at_shop_cents === null ? " El pago queda a tu favor para reservar otro turno." : ""
    }`,
    `Hoy también puedes pasarlo a otro día, sin cancelarlo, si todavía no lo cambiaste ${MAX_MOVES} veces.`,
  ];
  return {
    subject: `Tu turno es mañana, ${day}`,
    html: emailHtml(
      lines.join("\n\n"),
      `<a href="${escapeHtml(`${siteUrl}/bookings`)}">Ver mis turnos</a><br>Te escribimos porque reservaste un turno en Weekend Clothing and Barber.`,
    ),
  };
}
