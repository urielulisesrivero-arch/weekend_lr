import { parsePhone } from "@/features/users/domain/phone";
import { emailHtml, escapeHtml } from "@/shared/lib/email-html";
import type { ShopSettings } from "./settings";

const LABELS: Record<keyof ShopSettings, string> = {
  transfer_alias: "Alias",
  cvu: "CVU",
  account_holder: "Titular de la cuenta",
  mercado_pago_url: "Link de Mercado Pago",
  whatsapp: "WhatsApp",
};
const FIELDS = Object.keys(LABELS) as (keyof ShopSettings)[];

export type SettingsChange = { field: keyof ShopSettings; old_value: string; new_value: string };

export function listChanges(before: ShopSettings, after: ShopSettings): SettingsChange[] {
  return FIELDS.filter((field) => before[field] !== after[field]).map((field) => ({
    field,
    old_value: before[field],
    new_value: after[field],
  }));
}

/** For example "Alias: antes alias.viejo, ahora alias.nuevo". */
export function describeChange({ field, old_value, new_value }: SettingsChange) {
  const show = (value: string) =>
    (field === "whatsapp" && parsePhone(value)?.display) || value || "vacío";
  return `${LABELS[field]}: antes ${show(old_value)}, ahora ${show(new_value)}`;
}

/** The email to the admins, so nobody changes where the customers transfer without them knowing. */
export function writeChangesEmail(who: string, changes: SettingsChange[], siteUrl: string) {
  return {
    subject: "Cambiaron los datos de pago o contacto",
    html: emailHtml(
      [
        `${who} cambió estos datos de la página:`,
        changes.map(describeChange).join("\n"),
        "Los clientes ya ven los datos nuevos. Si no esperabas este cambio, revísalo ahora.",
      ].join("\n\n"),
      `<a href="${escapeHtml(`${siteUrl}/admin/settings`)}">Ver Pagos y contacto</a><br>Recibes este aviso porque eres admin de la página.`,
    ),
  };
}
