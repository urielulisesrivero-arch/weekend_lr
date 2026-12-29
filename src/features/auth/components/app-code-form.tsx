"use client";

import { useActionState } from "react";
import type { FormState } from "@/shared/lib/form-state";
import { CodeField } from "./code-form";

type Props = {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  /** False if the person first has to see something above the field. */
  autoFocus?: boolean;
};

/** Asks for the code that the authenticator app shows. */
export function AppCodeForm({ action, submitLabel, autoFocus = true }: Props) {
  const [state, submit, pending] = useActionState(action, {});
  return (
    <form action={submit}>
      <CodeField autoFocus={autoFocus} errors={state.errors?.code} />
      <button disabled={pending}>{submitLabel}</button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
