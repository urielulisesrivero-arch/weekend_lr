"use client";

import { useActionState, useState, type MouseEvent } from "react";
import { describeHours, weekdayName, type OpeningDay } from "../domain/opening-day";
import { saveOpeningDay, type ScheduleState } from "../server/actions";
import { ClosingWarning } from "./closing-warning";
import { HoursFields } from "./hours-fields";

/** The browser cannot show what is wrong in the hidden hours of a closed day, so it skips them. */
function checkOnlyOpenDays({ currentTarget }: MouseEvent<HTMLButtonElement>) {
  const form = currentTarget.form!;
  form.noValidate = !form.querySelector<HTMLInputElement>('[name="open"]')!.checked;
}

/** One line with the hours of the day, which opens the form to change them. */
export function OpeningDayForm({ day }: { day: OpeningDay }) {
  const [state, action, pending] = useActionState(saveOpeningDay.bind(null, day.weekday), {});
  // The warning is about what was sent, so it goes away when the form changes.
  const [edited, setEdited] = useState<ScheduleState>();
  const name = weekdayName(day.weekday);
  const id = `day-${day.weekday}`;
  const open = state.values ? state.values.open === "on" : day.open;
  return (
    <details>
      <summary>
        {name}: {describeHours(day)}
      </summary>
      <form action={action} onChange={() => setEdited(state)} aria-label={name}>
        <p>
          <input
            // React keeps the first default of a checkbox, so a saved change needs a new one.
            key={String(open)}
            id={`${id}-open`}
            type="checkbox"
            name="open"
            defaultChecked={open}
          />{" "}
          <label htmlFor={`${id}-open`}>Abierto</label>
        </p>
        {/* The styles hide these while the day is closed. */}
        <HoursFields id={id} state={state} hours={day} />
        <button disabled={pending} onClick={checkOnlyOpenDays}>
          Guardar {name.toLowerCase()}
        </button>
        {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
      </form>
      {state !== edited && <ClosingWarning {...{ state, action, pending }} />}
    </details>
  );
}
