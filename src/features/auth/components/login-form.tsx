"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { login } from "../server/actions";
import { ConfirmEmailForm } from "./confirm-email-form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, {});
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
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <button disabled={pending}>Iniciar sesión</button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
