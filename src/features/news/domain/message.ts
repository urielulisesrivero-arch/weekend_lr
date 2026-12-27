import { z } from "zod";
import { BIRTHDAY_DISCOUNT_PERCENT } from "@/features/birthday-discount/domain/birthday";
import { PHOTO_WIDTH, type Photo } from "./photo";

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
  /** Only when the message has a photo. */
  photoAlt: z
    .string()
    .trim()
    .min(1, "Escribe qué se ve en la foto.")
    .max(200, "La descripción es demasiado larga. Usa hasta 200 letras.")
    .optional(),
});
export type Message = { subject: string; body: string; photo?: Photo | null };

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

/** Some email apps only understand the width of the tag, and others the one of the style. */
const photoHtml = ({ url, alt }: Photo) =>
  `\n<p><img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" width="${PHOTO_WIDTH}" style="display: block; width: 100%; max-width: ${PHOTO_WIDTH}px; height: auto"></p>`;

/** The email that one person gets. The name is the first word of the full name. */
export function writeEmail(
  { subject, body, photo }: Message,
  fullName: string,
  unsubscribeUrl: string,
) {
  const [name = ""] = fullName.trim().split(/\s+/);
  const personal = (text: string) => text.replace(/\{\s*nombre\s*\}/gi, () => name);
  const text = personal(body);
  const reason =
    "Recibes este correo porque aceptaste las novedades de Weekend Clothing and Barber.";
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replaceAll("\n", "<br>")}</p>`)
    .join("\n");
  return {
    subject: personal(subject),
    text,
    footer: `--\n${reason}\nPara dejar de recibirlas: ${unsubscribeUrl}`,
    html: `<!doctype html>
<html lang="es">
<body style="font-family: sans-serif; line-height: 1.5; max-width: 36em; margin: 0 auto; padding: 1em">
${paragraphs}${photo ? photoHtml(photo) : ""}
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
