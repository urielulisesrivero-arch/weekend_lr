import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { formatDay, weekdayName } from "@/features/schedule/domain/opening-day";
import { formatPesos } from "@/features/services/domain/price";
import { PeriodPicker } from "@/features/statistics/components/period-picker";
import { SalesChart } from "@/features/statistics/components/sales-chart";
import { parsePeriod } from "@/features/statistics/domain/period";
import { getStatistics } from "@/features/statistics/server/get-statistics";
import { Icon } from "@/shared/components/icon";

export const metadata: Metadata = { title: "Estadísticas" };

export default async function StatisticsPage({ searchParams }: PageProps<"/admin/statistics">) {
  await requireAdmin();
  const today = shopToday();
  const period = parsePeriod(await searchParams, today);
  const statistics = await getStatistics(period);
  return (
    <>
      <h1>Estadísticas</h1>
      <PeriodPicker period={period} today={today} />
      <h2>
        Del {formatDate(period.from)} al {formatDate(period.to)}
      </h2>
      <dl>
        <dt>
          <Icon name="wallet" /> Total vendido
        </dt>
        <dd>
          <strong>${formatPesos(statistics.total_cents)}</strong>
        </dd>
        <dt>
          <Icon name="calendar" /> Turnos vendidos
        </dt>
        <dd>
          <strong>{statistics.bookings}</strong>
        </dd>
        <dt>
          <Icon name="points" /> Puntos canjeados
        </dt>
        <dd>
          <strong>{statistics.points_redeemed}</strong>
        </dd>
      </dl>
      <p>
        Cada venta cuenta en el día del turno. Se suman los turnos confirmados. Si el cliente no
        vino, el pago le queda a favor y cuenta cuando lo usa en otro turno. Los puntos cuentan el
        día del canje, sin los que se devolvieron.
      </p>
      {statistics.bookings === 0 ? (
        <p>No hay ventas en este período.</p>
      ) : (
        <>
          <SalesChart
            caption="Los días con más ventas"
            rows={statistics.best_days.map((day) => ({
              ...day,
              label: formatDay(day.booking_date),
            }))}
          />
          <SalesChart
            caption="Ventas por día de la semana"
            rows={statistics.weekdays.map((day) => ({
              ...day,
              label: weekdayName(day.weekday % 7),
            }))}
          />
        </>
      )}
    </>
  );
}
