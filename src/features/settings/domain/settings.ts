import { z } from "zod";
import { parsePhone } from "@/features/users/domain/phone";
import { parseCvu } from "./cvu";

export type ShopSettings = {
  transfer_alias: string;
  cvu: string;
  account_holder: string;
  mercado_pago_url: string;
  whatsapp: string;
};

const MERCADO_PAGO_HOSTS = ["mercadopago.com.ar", "mercadopago.com", "mpago.la", "mpago.li"];

/** Returns a full https link to Mercado Pago, or null for any other address. */
export function parseMercadoPagoUrl(text: string): string | null {
  const address = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  url.protocol = "https:";
  const known = MERCADO_PAGO_HOSTS.some(
    (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
  );
  return known && !url.username && !url.password && !url.port ? url.href : null;
}

/** The link that opens a WhatsApp chat with this number. */
export function whatsappUrl(e164: string) {
  return `https://wa.me/${e164.replace(/\D/g, "")}`;
}

/** An empty field is allowed. Otherwise the text must be readable by the parser. */
function optional(parse: (text: string) => string | null | undefined, message: string) {
  return z
    .string()
    .trim()
    .transform((value, context) => {
      if (!value) return "";
      const parsed = parse(value);
      if (parsed) return parsed;
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    });
}

export const settingsSchema = z.object({
  transfer_alias: z
    .string()
    .trim()
    .regex(
      /^([A-Za-z0-9.-]{6,20})?$/,
      "El alias tiene entre 6 y 20 letras, números, puntos o guiones.",
    ),
  cvu: optional(parseCvu, "Ese CVU no es válido. Revisa que estén bien los 22 números."),
  account_holder: z.string().trim().max(120, "El nombre es demasiado largo."),
  mercado_pago_url: optional(
    parseMercadoPagoUrl,
    "Pega un link de Mercado Pago. Ejemplo: https://link.mercadopago.com.ar/tu-negocio.",
  ).pipe(z.string().max(300, "El link es demasiado largo.")),
  whatsapp: optional(
    (value) => parsePhone(value)?.e164,
    "Ese número no es válido. Revisa el código de área y los dígitos.",
  ),
});
