"use client";

import { useActionState, useState } from "react";
import { Field } from "@/shared/components/field";
import { PasswordField } from "@/shared/components/password-field";
import {
  changePassword,
  requestRecovery,
  sendRecoveryCode,
  type AuthState,
} from "../server/actions";
import { useCaptcha } from "./captcha";
import { CodeField, ResendCodeForm } from "./code-form";

/** Asks for the email, and then for its code and the new password. */
export function RecoveryForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(requestRecovery, {});
  const captcha = useCaptcha(state);
  const [corrected, setCorrected] = useState<AuthState>();
  if (state.confirmEmail && state !== corrected) {
    return (
      <NewPasswordForm
        email={state.confirmEmail}
        next={next}
        onCorrect={() => setCorrected(state)}
      />
    );
  }
  return (
    <form action={action}>
      <p>Escribe el correo de tu cuenta y te enviaremos un código para crear otra contraseña.</p>
      <Field
        label="Correo electrónico"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={state.errors?.email}
      />
      <button disabled={pending || !captcha.ready}>Enviar el código</button>
      {captcha.field}
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}

type Props = { email: string; next?: string; onCorrect: () => void };

function NewPasswordForm({ email, next, onCorrect }: Props) {
  const [state, change, changing] = useActionState(changePassword.bind(null, { email, next }), {});
  const [resent, resend, sending] = useActionState(sendRecoveryCode.bind(null, email), {});
  const pending = changing || sending;
  return (
    <>
      <p>
        Si hay una cuenta con {email}, te enviamos un código. Si no lo encuentras, revisa el correo
        no deseado.
      </p>
      <form action={change}>
        <CodeField defaultValue={state.values?.code} errors={state.errors?.code} />
        {/* Without minLength, because the notice of the browser disappears and seems a success. */}
        <PasswordField
          label="Contraseña nueva (mínimo 8 caracteres)"
          name="password"
          autoComplete="new-password"
          required
          errors={state.errors?.password}
        />
        <button disabled={pending}>Cambiar mi contraseña</button>
        {state.message && <p role="alert">{state.message}</p>}
      </form>
      <ResendCodeForm action={resend} state={resent} pending={pending} onCorrect={onCorrect} />
    </>
  );
}
