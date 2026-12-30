import { PERIOD_LABELS, type Period } from "@/features/missions/domain/mission";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { formatPesos } from "@/features/services/domain/price";

export type AdminChange = {
  item: "service" | "reward" | "mission" | "account";
  action: "added" | "changed" | "deleted";
  /** The name that it had then, or the points of a benefit. Null for an account. */
  item_name: string | null;
  /** The column. Null when it was added or deleted. */
  field: string | null;
  old_value: string | null;
  new_value: string | null;
};

const LABELS: Record<string, string> = {
  name: "Nombre",
  price_cents: "Precio",
  points: "Puntos",
  discount_percent: "Descuento",
  goal: "Turnos para cumplirla",
  period: "Cada cuánto",
  birth_date: "Fecha de nacimiento",
};

function showValue(field: string, value: string | null) {
  if (value === null) return "vacío";
  if (field === "price_cents") return `$${formatPesos(Number(value))}`;
  if (field === "discount_percent") return `${value}%`;
  if (field === "birth_date") return formatDate(value);
  if (field === "period") return PERIOD_LABELS[value as Period]?.toLowerCase() ?? value;
  return value;
}

/**
 * For example "Cambió el servicio Corte. Precio: antes $15.000, ahora $17.000". The history does not keep the
 * name of the person of an account, so it is the one that the account has now.
 */
export function describeAdminChange(change: AdminChange, accountName?: string) {
  const { item, action, field, old_value, new_value } = change;
  if (item === "account" && action === "deleted") return "Eliminó una cuenta y sus datos";
  const name = item === "account" ? (accountName ?? "un cliente") : change.item_name;
  const thing = {
    service: `el servicio ${name}`,
    reward: `el beneficio de ${name} puntos`,
    mission: `la misión ${name}`,
    account: `la cuenta de ${name}`,
  }[item];
  // Only the ones without an account are added by an admin.
  if (action === "added") return `Agregó ${item === "account" ? `al cliente ${name}` : thing}`;
  if (action === "deleted") return `Eliminó ${thing}`;
  if (field === "active") {
    if (item === "account") return `${new_value === "true" ? "Reactivó" : "Dio de baja"} ${thing}`;
    return `${new_value === "true" ? "Activó" : "Desactivó"} ${thing}`;
  }
  const column = field ?? "";
  return `Cambió ${thing}. ${LABELS[column] ?? column}: antes ${showValue(column, old_value)}, ahora ${showValue(column, new_value)}`;
}
