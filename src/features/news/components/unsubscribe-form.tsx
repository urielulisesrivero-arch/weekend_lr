"use client";

import { useActionState } from "react";
import { unsubscribe } from "../server/actions";

export function UnsubscribeForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(unsubscribe.bind(null, token), {});
  if (state.success) return <p role="status">{state.message}</p>;
  return (
    <form action={action}>
      <p>¿Quieres dejar de recibir las novedades y promociones de la barbería por correo?</p>
      <button disabled={pending}>Dejar de recibir novedades</button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
