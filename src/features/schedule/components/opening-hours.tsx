import { formatDate } from "../domain/closed-date";
import { describeHours, weekdayName, type OpeningDay } from "../domain/opening-day";
import type { ClosedDate } from "../server/schedule";

export function OpeningHours({ days, closed }: { days: OpeningDay[]; closed: ClosedDate[] }) {
  return (
    <section aria-labelledby="opening-hours-title">
      <h2 id="opening-hours-title">Horarios</h2>
      <ul>
        {days.map((day) => (
          <li key={day.weekday}>
            {weekdayName(day.weekday)}: {describeHours(day)}
          </li>
        ))}
      </ul>
      {closed.length > 0 && (
        <p>Además, cerramos el {closed.map((date) => formatDate(date.closed_on)).join(", ")}.</p>
      )}
    </section>
  );
}
