import { formatDate } from "../domain/closed-date";
import {
  describeHours,
  describeShifts,
  formatDay,
  weekdayName,
  type OpeningDay,
} from "../domain/opening-day";
import type { SpecialDate } from "../domain/special-date";
import type { ClosedDate } from "../server/schedule";

type Props = { days: OpeningDay[]; closed: ClosedDate[]; special: SpecialDate[] };

export function OpeningHours({ days, closed, special }: Props) {
  // A closed date wins over a special one.
  const open = special.filter((date) => !closed.some((item) => item.closed_on === date.special_on));
  return (
    <section aria-labelledby="opening-hours-title">
      <h2 id="opening-hours-title">Horarios</h2>
      <ul className="rows">
        {days.map((day) => (
          <li key={day.weekday}>
            <strong>{weekdayName(day.weekday)}:</strong> <span>{describeHours(day)}</span>
          </li>
        ))}
      </ul>
      {open.length > 0 && (
        <>
          <p>Fechas con horario especial:</p>
          <ul className="rows">
            {open.map((date) => (
              <li key={date.special_on}>
                <strong>{formatDay(date.special_on)}:</strong> <span>{describeShifts(date)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {closed.length > 0 && (
        <p>Además, cerramos el {closed.map((date) => formatDate(date.closed_on)).join(", ")}.</p>
      )}
    </section>
  );
}
