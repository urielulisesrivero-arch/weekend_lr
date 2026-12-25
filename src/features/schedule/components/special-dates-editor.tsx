"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { describeShifts, formatDay } from "../domain/opening-day";
import type { SpecialDate } from "../domain/special-date";
import { addSpecialDate, removeSpecialDate } from "../server/actions";
import { HoursFields } from "./hours-fields";

type Props = {
  dates: SpecialDate[];
  /** As YYYY-MM-DD. A closed date wins over its special hours. */
  closedDates: string[];
};

export function SpecialDatesEditor({ dates, closedDates }: Props) {
  const [state, action, pending] = useActionState(addSpecialDate, {});
  return (
    <section aria-labelledby="special-dates-title">
      <h2 id="special-dates-title">Fechas con horario especial</h2>
      <p>
        Para abrir un solo domingo, o para cambiar el horario de un solo día. Si quitas una fecha,
        los turnos ya reservados no se cancelan solos.
      </p>
      {dates.length > 0 && (
        <ul>
          {dates.map((date) => (
            <li key={date.special_on}>
              {formatDay(date.special_on)}: {describeShifts(date)}
              {closedDates.includes(date.special_on) && " (cerrada)"}{" "}
              <form action={removeSpecialDate.bind(null, date.special_on)}>
                <button aria-label={`Quitar el horario especial del ${formatDay(date.special_on)}`}>
                  Quitar
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form action={action} aria-label="Abrir una fecha">
        <Field
          label="Fecha"
          name="special_on"
          type="date"
          required
          defaultValue={state.values?.special_on}
          errors={state.errors?.special_on}
        />
        <HoursFields id="special" state={state} />
        <button disabled={pending}>Abrir esta fecha</button>
        {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
      </form>
    </section>
  );
}
