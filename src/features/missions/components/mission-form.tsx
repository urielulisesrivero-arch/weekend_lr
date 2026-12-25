"use client";

import { useActionState, useId } from "react";
import { Field } from "@/shared/components/field";
import { PERIOD_LABELS, PERIODS } from "../domain/mission";
import { saveMission } from "../server/actions";
import type { Mission } from "../server/list-missions";

type Props = { mission?: Mission; /** An admin approves it. */ manual: boolean };

/** Edits a mission, or adds one when none is given. */
export function MissionForm({ mission, manual }: Props) {
  const id = useId();
  const [state, action, pending] = useActionState(
    saveMission.bind(null, mission?.id ?? null, manual),
    {},
  );
  const { errors, values } = state;
  const period = values?.period ?? mission?.period ?? "month";
  const add = manual ? "Agregar misión que apruebas" : "Agregar misión de turnos";
  return (
    <form action={action} aria-label={mission ? `Editar ${mission.name}` : add}>
      <Field
        id={`${id}-name`}
        label="Nombre"
        name="name"
        required
        maxLength={80}
        defaultValue={values?.name ?? mission?.name}
        errors={errors?.name}
      />
      <div className="fields">
        {!manual && (
          <Field
            id={`${id}-goal`}
            label="Turnos pagados que pide"
            name="goal"
            inputMode="numeric"
            required
            defaultValue={values?.goal ?? mission?.goal ?? undefined}
            errors={errors?.goal}
          />
        )}
        <Field
          id={`${id}-points`}
          label="Puntos que da"
          name="points"
          inputMode="numeric"
          required
          defaultValue={values?.points ?? mission?.points}
          errors={errors?.points}
        />
        <p>
          <label htmlFor={`${id}-period`}>Cada cuánto se puede cumplir</label>
          <br />
          {/* React resets the form after saving, and a select only follows a new key. */}
          <select key={period} id={`${id}-period`} name="period" defaultValue={period}>
            {PERIODS.map((value) => (
              <option key={value} value={value}>
                {PERIOD_LABELS[value]}
              </option>
            ))}
          </select>
          {errors?.period && <span role="alert">{errors.period[0]}</span>}
        </p>
      </div>
      <button disabled={pending}>{mission ? "Guardar cambios" : add}</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
