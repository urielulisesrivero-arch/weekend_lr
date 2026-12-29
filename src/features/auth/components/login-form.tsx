"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { Icon } from "@/shared/components/icon";
import { PasswordField } from "@/shared/components/password-field";
import { login } from "../server/actions";
import { useCaptcha } from "./captcha";
import { ConfirmEmailForm } from "./confirm-email-form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, {});
  const captcha = useCaptcha(state);
  if (state.confirmEmail) return <ConfirmEmailForm email={state.confirmEmail} next={next} />;
  return (
    <form action={action}>
      {next && <input type="hidden" name="next" value={next} />}
      <Field
        label="Correo electrónico"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
      />
      <PasswordField label="Contraseña" name="password" autoComplete="current-password" required />
      <button className="wide" disabled={pending || !captcha.ready}>
        <Icon name="login" />
        Iniciar sesión
      </button>
      {captcha.field}
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
