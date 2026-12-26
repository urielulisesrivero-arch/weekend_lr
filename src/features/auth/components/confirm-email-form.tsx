"use client";

import { useActionState } from "react";
import { confirmAccount, sendCode } from "../server/actions";
import { CodeField, ResendCodeForm } from "./code-form";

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
        <CodeField errors={state.errors?.code} />
        <button disabled={pending}>Confirmar mi cuenta</button>
        {state.message && <p role="alert">{state.message}</p>}
      </form>
      <ResendCodeForm action={resend} state={resent} pending={pending} onCorrect={onCorrect} />
      {registration && (
        <p>Si ya tenías una cuenta con este correo, no te llegará ningún código: inicia sesión.</p>
      )}
    </>
  );
}
