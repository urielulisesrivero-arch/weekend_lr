import { z } from "zod";
import { BIRTHDAY_DISCOUNT_PERCENT } from "@/features/birthday-discount/domain/birthday";

/** Admins write this where the name of the customer goes. */
export const NAME_PLACEHOLDER = "{nombre}";

export const messageSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1, "Escribe el asunto.")
    .max(150, "El asunto es demasiado largo. Usa hasta 150 letras."),
  body: z
    .string()
    // Browsers send each line break as two characters.
    .transform((value) => value.replaceAll("\r\n", "\n").trim())
    .pipe(
      z
        .string()
        .min(1, "Escribe el mensaje.")
        .max(5000, "El mensaje es demasiado largo. Usa hasta 5.000 letras."),
    ),
});
export type Message = z.infer<typeof messageSchema>;

export function birthdayMessage(siteUrl: string): Message {
  return {
    subject: `¡Feliz cumpleaños, ${NAME_PLACEHOLDER}!`,
    body: `¡Feliz cumpleaños, ${NAME_PLACEHOLDER}!

Para festejarlo tienes un ${BIRTHDAY_DISCOUNT_PERCENT}% de descuento en un turno. Cuando reservas, la página te muestra en qué días lo puedes usar. Ese día trae tu DNI físico.

Reserva aquí: ${siteUrl}/bookings/new

Si ya reservaste con tu descuento, ¡te esperamos!`,
  };
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** The email that one person gets. The name is the first word of the full name. */
export function writeEmail({ subject, body }: Message, fullName: string, unsubscribeUrl: string) {
  const [name = ""] = fullName.trim().split(/\s+/);
  const personal = (text: string) => text.replace(/\{\s*nombre\s*\}/gi, () => name);
  const text = personal(body);
  const reason = "Recibes este correo porque aceptaste las novedades de Weekend Clothing and Barber.";
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replaceAll("\n", "<br>")}</p>`)
    .join("\n");
  return {
    subject: personal(subject),
    text: `${text}\n\n--\n${reason}\nPara dejar de recibirlas: ${unsubscribeUrl}`,
    html: `<!doctype html>
<html lang="es">
<body style="font-family: sans-serif; line-height: 1.5; max-width: 36em; margin: 0 auto; padding: 1em">
${paragraphs}
<hr>
<p style="font-size: 0.85em">${reason}<br><a href="${escapeHtml(unsubscribeUrl)}">Dejar de recibir novedades</a></p>
</body>
</html>`,
  };
}

const people = (count: number) => (count === 1 ? "1 persona" : `${count} personas`);

export type DeliveryCount = { sent: number; unconfirmed: number; pending: number };

/** Tells the admin how a message is going. */
export function describeDelivery({ sent, unconfirmed, pending }: DeliveryCount) {
  return [
    `Enviado a ${people(sent)}.`,
    ...(pending ? [`Falta enviarlo a ${people(pending)}.`] : []),
    ...(unconfirmed
      ? [
          `No pudimos confirmar el envío a ${people(unconfirmed)}. No lo repetimos, porque quizás ya les llegó.`,
        ]
      : []),
  ].join(" ");
}

export const sendLabel = (count: number) => `Enviar a ${people(count)}`;
