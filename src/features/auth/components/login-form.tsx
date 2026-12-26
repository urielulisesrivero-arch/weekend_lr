"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { login } from "../server/actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(login, {});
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
