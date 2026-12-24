import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { formatPesos } from "@/features/services/domain/price";
import type { BalanceMovement } from "../server/balance";

function describe({ kind, note, booking }: BalanceMovement) {
  if (kind === "note") return note;
  const day = booking && formatDate(booking.booking_date);
  return kind === "booking_paid"
    ? `Usó su saldo en el turno del ${day}`
    : `Quedó a favor el pago del turno del ${day}`;
}

export function BalanceHistory({ movements }: { movements: BalanceMovement[] }) {
  if (movements.length === 0) return <p>Todavía no hay notas.</p>;
  return (
    <ul>
      {movements.map((item) => (
        <li key={item.id}>
          {formatDate(shopToday(new Date(item.created_at)))}: {describe(item)}
          {item.amount_cents !== 0 && (
            <strong>
              {" "}
              ({item.amount_cents > 0 ? "+" : "-"}${formatPesos(Math.abs(item.amount_cents))})
            </strong>
          )}
        </li>
      ))}
    </ul>
  );
}
