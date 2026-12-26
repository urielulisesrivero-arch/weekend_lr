"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { confirmAccount, sendCode } from "../server/actions";

type Props = {
  email: string;
  next?: string;
  /** What the person wrote to register, or undefined if they are signing in. */
  registration?: FormData;
  onCorrect?: () => void;
};

/** Asks for the code of the email that confirms an account. */
export function ConfirmEmailForm({ email, next, registration, onCorrect }: Props) {
  const [state, confirm, confirming] = useActionState(
    confirmAccount.bind(null, { email, next, registration }),
    {},
  );
  const [resent, resend, sending] = useActionState(sendCode.bind(null, email), {});
  const pending = confirming || sending;
  return (
    <>
      <h2>Confirma tu correo</h2>
      <p>
        {registration
          ? `Te enviamos un código a ${email}.`
          : `Tu cuenta no está confirmada. Escribe el código que enviamos a ${email}, o pide otro.`}{" "}
        Si no lo encuentras, revisa el correo no deseado.
      </p>
      <form action={confirm}>
        <Field
          label="Código de 6 números"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          errors={state.errors?.code}
        />
        <button disabled={pending}>Confirmar mi cuenta</button>
        {state.message && <p role="alert">{state.message}</p>}
      </form>
      <form action={resend}>
        <button className="secondary" disabled={pending}>
          Enviar otro código
        </button>{" "}
        {onCorrect && (
          <button type="button" className="secondary" disabled={pending} onClick={onCorrect}>
            Cambiar el correo
          </button>
        )}
        {resent.message && <p role={resent.success ? "status" : "alert"}>{resent.message}</p>}
      </form>
      {registration && (
        <p>Si ya tenías una cuenta con este correo, no te llegará ningún código: inicia sesión.</p>
      )}
    </>
  );
}
