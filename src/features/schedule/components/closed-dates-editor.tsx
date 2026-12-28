"use client";

import { useActionState, useState } from "react";
import { Field } from "@/shared/components/field";
import { formatDate } from "../domain/closed-date";
import { formatDay } from "../domain/opening-day";
import { addClosedDate, removeClosedDate, type ScheduleState } from "../server/actions";
import type { ClosedDate } from "../server/schedule";
import { ClosingWarning } from "./closing-warning";

export function ClosedDatesEditor({ dates }: { dates: ClosedDate[] }) {
  const [state, action, pending] = useActionState(addClosedDate, {});
  // The warning is about what was sent, so it goes away when the form changes.
  const [edited, setEdited] = useState<ScheduleState>();
  const date = state.values?.closed_on;
  return (
    <section aria-labelledby="closed-dates-title">
      <h2 id="closed-dates-title">Fechas cerradas</h2>
      <p>Para feriados o días especiales. Los turnos ya reservados no se cancelan solos.</p>
      {dates.length > 0 && (
        <ul>
          {dates.map(({ closed_on, reason }) => (
            <li key={closed_on}>
              {formatDate(closed_on)}
              {reason && `: ${reason}`}{" "}
              <form action={removeClosedDate.bind(null, closed_on)}>
                <button aria-label={`Volver a abrir el ${formatDate(closed_on)}`}>
                  Volver a abrir
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <form action={action} onChange={() => setEdited(state)} aria-label="Cerrar una fecha">
        <Field
          label="Fecha"
          name="closed_on"
          type="date"
          required
          defaultValue={date}
          errors={state.errors?.closed_on}
        />
        <Field
          label="Motivo (opcional)"
          name="reason"
          maxLength={80}
          defaultValue={state.values?.reason}
          errors={state.errors?.reason}
        />
        <button disabled={pending}>Cerrar esta fecha</button>
        {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
      </form>
      {state !== edited && date && (
        <ClosingWarning
          {...{ state, action, pending }}
          accept={`Sí, cerrar el ${formatDay(date).toLowerCase()}`}
        />
      )}
    </section>
  );
}
