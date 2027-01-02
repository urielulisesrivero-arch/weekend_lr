import type { ReactNode } from "react";
import { Icon } from "@/shared/components/icon";
import { formatDate, shopToday } from "../domain/closed-date";
import { hoursOn } from "../domain/open-dates";
import {
  describeHours,
  describeShifts,
  formatDay,
  weekdayName,
  type OpeningDay,
} from "../domain/opening-day";
import type { SpecialDate } from "../domain/special-date";
import type { ClosedDate } from "../server/schedule";

type Props = {
  days: OpeningDay[];
  closed: ClosedDate[];
  special: SpecialDate[];
  contact?: ReactNode;
};

export function OpeningHours({ days, closed, special, contact }: Props) {
  // A closed date wins over a special one.
  const open = special.filter((date) => !closed.some((item) => item.closed_on === date.special_on));
  const today = shopToday();
  const weekday = new Date(today).getUTCDay();
  // Its line is about today, not about every week, so it also counts the closed and special dates.
  const hours = hoursOn(
    today,
    days,
    closed.map((date) => date.closed_on),
    special,
  );
  return (
    <section className="tile" aria-labelledby="opening-hours-title">
      <div className="tile-head">
        <h2 id="opening-hours-title">
          <Icon name="clock" />
          Horarios
        </h2>
        {contact}
      </div>
      <ul className="rows week-days">
        {days.map((day) => (
          <li key={day.weekday} className={day.weekday === weekday ? "today" : undefined}>
            <strong>
              {day.weekday === weekday ? (
                <>
                  Hoy<span className="visually-hidden"> ({weekdayName(day.weekday)})</span>
                </>
              ) : (
                weekdayName(day.weekday)
              )}
            </strong>{" "}
            <span>
              {day.weekday !== weekday
                ? describeHours(day)
                : hours
                  ? describeShifts(hours)
                  : "Cerrado"}
            </span>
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
