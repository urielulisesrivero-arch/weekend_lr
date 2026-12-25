import { formatPesos } from "@/features/services/domain/price";

type Row = { label: string; bookings: number; total_cents: number };

/** A bar chart that is also a table, so every value can be read without the bars. */
export function SalesChart({ caption, rows }: { caption: string; rows: Row[] }) {
  const highest = Math.max(1, ...rows.map((row) => row.total_cents));
  return (
    <table style={{ width: "100%", maxWidth: "40rem", marginBlock: "1.5rem" }}>
      <caption style={{ textAlign: "start" }}>{caption}</caption>
      <thead>
        <tr style={{ textAlign: "start" }}>
          <th scope="col" style={{ textAlign: "start" }}>
            Día
          </th>
          <th scope="col" style={{ textAlign: "end" }}>
            Turnos
          </th>
          <th scope="col" style={{ textAlign: "start", width: "60%" }}>
            Total vendido
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" style={{ textAlign: "start", fontWeight: "normal" }}>
              {row.label}
            </th>
            <td style={{ textAlign: "end" }}>{row.bookings}</td>
            <td>
              ${formatPesos(row.total_cents)}
              <div
                aria-hidden
                style={{
                  width: `${(row.total_cents / highest) * 100}%`,
                  height: "0.75rem",
                  background: "var(--ink)",
                  borderRadius: "0 4px 4px 0",
                }}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
