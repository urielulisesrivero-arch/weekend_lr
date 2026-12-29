"use client";

import type { ComponentProps } from "react";
import { Field } from "@/shared/components/field";
import type { FormState } from "@/shared/lib/form-state";
import { useCaptcha } from "./captcha";

/** The field for the code of an email. */
export function CodeField(props: Omit<ComponentProps<typeof Field>, "label" | "name">) {
  return (
    <Field
      label="Código de 6 números"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus
      required
      {...props}
    />
  );
}

type Props = {
  action: (formData: FormData) => void;
  state: FormState;
  pending: boolean;
  onCorrect?: () => void;
};

/** Asks for another code, or goes back to correct the email. */
export function ResendCodeForm({ action, state, pending, onCorrect }: Props) {
  const captcha = useCaptcha(state);
  return (
    <form action={action}>
      <button className="secondary" disabled={pending || !captcha.ready}>
        Enviar otro código
      </button>{" "}
      {onCorrect && (
        <button type="button" className="secondary" disabled={pending} onClick={onCorrect}>
          Cambiar el correo
        </button>
      )}
      {captcha.field}
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
