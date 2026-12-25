import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { CopyButton } from "@/shared/components/copy-button";
import { MOVEMENT_LABELS, REDEMPTION_STATUS_LABELS } from "../domain/points";
import type { Movement, Redemption } from "../server/points";

export function RedemptionList({ redemptions }: { redemptions: Redemption[] }) {
  if (redemptions.length === 0) return <p>Todavía no canjeaste puntos.</p>;
  return (
    <ul className="rows">
      {redemptions.map((item) => (
        <li key={item.code}>
          <span>
            <strong>{item.code}</strong>: {item.discount_percent}% de descuento.
          </span>{" "}
          <span className={item.status === "active" ? "badge confirmed" : "badge"}>
            {REDEMPTION_STATUS_LABELS[item.status]}.
          </span>
          {item.status === "active" && (
            <span>
              <CopyButton text={item.code} label={`Copiar ${item.code}`} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function MovementList({ movements }: { movements: Movement[] }) {
  if (movements.length === 0) return <p>Todavía no tienes movimientos.</p>;
  return (
    <ul className="rows">
      {movements.map((item) => (
        <li key={item.id}>
          <span>
            {formatDate(shopToday(new Date(item.created_at)))}: {MOVEMENT_LABELS[item.kind]},
          </span>{" "}
          <strong>
            {item.points > 0 && "+"}
            {item.points} puntos
          </strong>
        </li>
      ))}
    </ul>
  );
}
