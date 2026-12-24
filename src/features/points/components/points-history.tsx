import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { MOVEMENT_LABELS, REDEMPTION_STATUS_LABELS } from "../domain/points";
import type { Movement, Redemption } from "../server/points";

export function RedemptionList({ redemptions }: { redemptions: Redemption[] }) {
  if (redemptions.length === 0) return <p>Todavía no canjeaste puntos.</p>;
  return (
    <ul>
      {redemptions.map((item) => (
        <li key={item.code}>
          <strong>{item.code}</strong>: {item.discount_percent}% de descuento.{" "}
          {REDEMPTION_STATUS_LABELS[item.status]}.
        </li>
      ))}
    </ul>
  );
}

export function MovementList({ movements }: { movements: Movement[] }) {
  if (movements.length === 0) return <p>Todavía no tienes movimientos.</p>;
  return (
    <ul>
      {movements.map((item) => (
        <li key={item.id}>
          {formatDate(shopToday(new Date(item.created_at)))}: {MOVEMENT_LABELS[item.kind]},{" "}
          {item.points > 0 && "+"}
          {item.points} puntos
        </li>
      ))}
    </ul>
  );
}
