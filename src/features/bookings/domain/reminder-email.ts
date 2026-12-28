import { formatDay } from "@/features/schedule/domain/opening-day";
import { SHOP_ADDRESS } from "@/features/settings/domain/place";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";

export type Reminder = {
  full_name: string;
  service_name: string;
  has_birthday_discount: boolean;
};

/** The email of the day before a confirmed booking. The hours are for example "de 10:30 a 13:30". */
export function writeReminderEmail(
  { full_name, service_name, has_birthday_discount }: Reminder,
  date: string,
  hours: string,
  siteUrl: string,
) {
  const day = formatDay(date).toLowerCase();
  const [name = ""] = full_name.trim().split(/\s+/);
  const lines = [
    `Hola, ${name}:`,
    `Te recordamos que tu turno es mañana, ${day} (${service_name}).`,
    `Atendemos ${hours}. Te esperamos en ${SHOP_ADDRESS}.`,
    ...(has_birthday_discount ? ["Tiene el descuento de cumpleaños: trae tu DNI físico."] : []),
    'Si no puedes venir, hoy es el último día para cancelarlo en "Mis turnos". El pago queda a tu favor para reservar otro turno.',
  ];
  return {
    subject: `Tu turno es mañana, ${day}`,
    html: emailHtml(
      lines.join("\n\n"),
      `<a href="${escapeHtml(`${siteUrl}/bookings`)}">Ver mis turnos</a><br>Te escribimos porque reservaste un turno en Weekend Clothing and Barber.`,
    ),
  };
}
