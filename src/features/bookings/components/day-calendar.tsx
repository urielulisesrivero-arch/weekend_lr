import type { ReactNode } from "react";
import { BIRTHDAY_DISCOUNT_PERCENT } from "@/features/birthday-discount/domain/birthday";
import { givesDoublePoints } from "@/features/points/domain/reward";
import { groupByWeek, shortDay } from "@/features/schedule/domain/calendar";
import type { OpenDate } from "@/features/schedule/domain/open-dates";
import { formatDay, weekdayName } from "@/features/schedule/domain/opening-day";

const DOUBLE = "x2";
const BIRTHDAY = `${BIRTHDAY_DISCOUNT_PERCENT}%`;
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0].map(weekdayName);

type Props = {
  legend: ReactNode;
  /** All the days in a row, as YYYY-MM-DD. */
  days: string[];
  /** The ones that can be chosen. */
  dates: OpenDate[];
  birthdayDates: string[];
  /** Why an open day cannot be chosen, or undefined when it can. */
  whyBlocked?: (date: string) => string | undefined;
  value: string;
  onChange: (date: string) => void;
};

/** Radio buttons that look like a calendar, so the keyboard and screen readers already know them. */
export function DayCalendar({
  legend,
  days,
  dates,
  birthdayDates,
  whyBlocked,
  value,
  onChange,
}: Props) {
  const open = new Set(dates.map(({ date }) => date));
  const birthdays = new Set(birthdayDates.filter((date) => open.has(date)));
  const hasDouble = dates.some(({ date }) => givesDoublePoints(date));

  function day(date: string) {
    const blocked = open.has(date) ? whyBlocked?.(date) : "cerrado";
    const isOpen = blocked === undefined;
    const double = isOpen && givesDoublePoints(date);
    const birthday = isOpen && birthdays.has(date);
    const description = [
      formatDay(date),
      ...(blocked ? [blocked] : []),
      ...(double ? ["puntos dobles"] : []),
      ...(birthday ? [`${BIRTHDAY} por tu cumpleaños`] : []),
    ].join(", ");
    return (
      <label>
        <input
          type="radio"
          name="date"
          value={date}
          aria-label={description}
          disabled={!isOpen}
          checked={date === value}
          onChange={() => onChange(date)}
        />
        <span>{shortDay(date, date === days[0])}</span>
        {(double || birthday) && (
          <small>{[...(double ? [DOUBLE] : []), ...(birthday ? [BIRTHDAY] : [])].join(" ")}</small>
        )}
      </label>
    );
  }

  return (
    <fieldset className="calendar">
      <legend>{legend}</legend>
      <table>
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col" abbr={name}>
                <span aria-hidden="true">{name.slice(0, 3)}</span>
                <span className="visually-hidden">{name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupByWeek(days).map((week, row) => (
            <tr key={row}>
              {week.map((date, column) => (
                <td key={column}>{date && day(date)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {whyBlocked
          ? "Los días tachados están cerrados, o no puedes elegirlos para este turno."
          : "Los días tachados están cerrados."}
        {hasDouble && ` ${DOUBLE}: sumas el doble de puntos.`}
        {birthdays.size > 0 && ` ${BIRTHDAY}: puedes usar tu descuento de cumpleaños.`}
      </p>
    </fieldset>
  );
}
