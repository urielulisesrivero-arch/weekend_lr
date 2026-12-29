"use client";

import { useActionState, useState } from "react";
import { Field } from "@/shared/components/field";
import { PasswordField } from "@/shared/components/password-field";
import {
  changePassword,
  changePasswordWithApp,
  requestRecovery,
  sendRecoveryCode,
  type AuthState,
  type RecoveryState,
} from "../server/actions";
import { AppCodeForm } from "./app-code-form";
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
  // Kept to save it after the code of the app, for the accounts that have one.
  const [password, setPassword] = useState("");
  const [state, change, changing] = useActionState(
    (previous: RecoveryState, formData: FormData) => {
      setPassword(String(formData.get("password")));
      return changePassword({ email, next }, previous, formData);
    },
    {},
  );
  const [resent, resend, sending] = useActionState(sendRecoveryCode.bind(null, email), {});
  const pending = changing || sending;
  if (state.needsAppCode) {
    return (
      <>
        <p>Ahora escribe el código que muestra para Weekend la aplicación de tu celular.</p>
        <AppCodeForm
          key="app"
          action={changePasswordWithApp.bind(null, { password, next })}
          submitLabel="Cambiar mi contraseña"
        />
        {/* The code of the email was already used, so a failure to save needs another one. */}
        <button type="button" className="secondary" onClick={onCorrect}>
          Pedir otro código por correo
        </button>
        <p>Si perdiste tu celular, comunícate con quien administra la página.</p>
      </>
    );
  }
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
