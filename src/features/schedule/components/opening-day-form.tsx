"use client";

import { useActionState } from "react";
import { weekdayName, type OpeningDay } from "../domain/opening-day";
import { saveOpeningDay } from "../server/actions";
import { HoursFields } from "./hours-fields";

export function OpeningDayForm({ day }: { day: OpeningDay }) {
  const [state, action, pending] = useActionState(saveOpeningDay.bind(null, day.weekday), {});
  const name = weekdayName(day.weekday);
  const id = `day-${day.weekday}`;
  const open = state.values ? state.values.open === "on" : day.open;
  return (
    <form action={action} aria-label={name}>
      <h2>{name}</h2>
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
      <HoursFields id={id} state={state} hours={day} />
      <button disabled={pending}>Guardar {name.toLowerCase()}</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
