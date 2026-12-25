import { Field } from "@/shared/components/field";
import type { FormState } from "@/shared/lib/form-state";
import { shortTime, type Hours } from "../domain/opening-day";

const TIMES = [
  ["first_opens", "Abre"],
  ["first_closes", "Cierra"],
  ["second_opens", "Vuelve a abrir (opcional)"],
  ["second_closes", "Vuelve a cerrar (opcional)"],
] as const;

type Props = {
  /** Starts the id of each field, because the page repeats these fields. */
  id: string;
  state: FormState;
  hours?: Hours;
};

export function HoursFields({ id, state, hours }: Props) {
  return (
    <div className="fields">
      {TIMES.map(([field, label]) => (
        <Field
          key={field}
          id={`${id}-${field}`}
          label={label}
          name={field}
          type="time"
          defaultValue={state.values?.[field] ?? shortTime(hours?.[field] ?? null)}
          errors={state.errors?.[field]}
        />
      ))}
    </div>
  );
}
