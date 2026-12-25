"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { setBirthDate } from "../server/actions";

type Props = { userId: string; email: string; birthDate: string };

/** Lets an admin correct the date, because customers cannot change it. */
export function BirthDateForm({ userId, email, birthDate }: Props) {
  const [state, action, pending] = useActionState(setBirthDate.bind(null, userId), {});
  return (
    // Two customers can share a name, but not an email.
    <form action={action} aria-label={`Fecha de nacimiento de ${email}`}>
      <Field
        id={`birth-date-${userId}`}
        label="Fecha de nacimiento"
        name="birthDate"
        type="date"
        required
        defaultValue={state.values?.birthDate ?? birthDate}
        errors={state.errors?.birthDate}
      />
      <button className="secondary" disabled={pending}>
        Corregir fecha
      </button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
