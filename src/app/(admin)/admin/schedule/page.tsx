import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { ClosedDatesEditor } from "@/features/schedule/components/closed-dates-editor";
import { OpeningDayForm } from "@/features/schedule/components/opening-day-form";
import { SpecialDatesEditor } from "@/features/schedule/components/special-dates-editor";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";

export const metadata: Metadata = { title: "Días y horarios" };

export default async function AdminSchedulePage() {
  await requireAdmin();
  const [days, closedDates, specialDates] = await Promise.all([
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
  ]);
  return (
    <>
      <h1>Días y horarios</h1>
      <ClosedDatesEditor dates={closedDates} />
      <SpecialDatesEditor
        dates={specialDates}
        closedDates={closedDates.map((item) => item.closed_on)}
      />
      <section aria-labelledby="week-title" className="week">
        <h2 id="week-title">Horario de la semana</h2>
        <p>Toca un día para cambiarlo.</p>
        {days.map((day) => (
          <OpeningDayForm key={day.weekday} day={day} />
        ))}
      </section>
    </>
  );
}
