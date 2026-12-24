import { requireAdmin } from "@/features/auth/server/session";
import { ClosedDatesEditor } from "@/features/schedule/components/closed-dates-editor";
import { OpeningDayForm } from "@/features/schedule/components/opening-day-form";
import { listClosedDates, listOpeningDays } from "@/features/schedule/server/schedule";

export default async function AdminSchedulePage() {
  await requireAdmin();
  const [days, closedDates] = await Promise.all([listOpeningDays(), listClosedDates()]);
  return (
    <>
      <h1>Días y horarios</h1>
      {days.map((day) => (
        <OpeningDayForm key={day.weekday} day={day} />
      ))}
      <ClosedDatesEditor dates={closedDates} />
    </>
  );
}
