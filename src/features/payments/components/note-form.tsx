"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { NOTE_KINDS } from "../domain/balance";
import { addBalanceNote } from "../server/actions";

export function NoteForm({ customerId }: { customerId: string }) {
  const [state, action, pending] = useActionState(addBalanceNote.bind(null, customerId), {});
  const { errors, values } = state;
  return (
    <form action={action} aria-label="Agregar una nota">
      <fieldset>
        <legend>Qué quieres anotar</legend>
        {NOTE_KINDS.map(({ value, label }) => (
          <p key={value}>
            <label>
              <input
                type="radio"
                name="kind"
                value={value}
                required
                defaultChecked={values?.kind === value}
              />{" "}
              {label}
            </label>
          </p>
        ))}
        {errors?.kind && <p role="alert">{errors.kind[0]}</p>}
      </fieldset>
      <Field
        label="Monto en pesos"
        name="amount"
        inputMode="numeric"
        placeholder="5.000"
        defaultValue={values?.amount}
        errors={errors?.amount}
      />
      <p>
        <label htmlFor="note">Nota</label>
        <br />
        <textarea
          id="note"
          name="note"
          rows={3}
          maxLength={500}
          required
          defaultValue={values?.note}
          aria-invalid={errors?.note ? true : undefined}
          aria-describedby={errors?.note ? "note-error" : undefined}
        />
        {errors?.note && (
          <span id="note-error" role="alert">
            {errors.note[0]}
          </span>
        )}
      </p>
      <button disabled={pending}>Guardar nota</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
