"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { logoutEverywhere } from "../server/actions";

/** For whoever loses a phone, or left their account open in another place. */
export function LogoutEverywhere() {
  const [state, action, pending] = useActionState(logoutEverywhere, {});
  return (
    <div role="group" aria-labelledby="devices-title">
      <h2 id="devices-title">Tus dispositivos</h2>
      <p>¿Perdiste el celular o dejaste tu cuenta abierta en otro lugar?</p>
      <ConfirmButton
        label="Cerrar la sesión en todos los dispositivos"
        name="Cerrar la sesión en todos los dispositivos"
        warning="También se cierra en este, y tendrás que volver a entrar. En los otros puede tardar hasta una hora."
        canUndo
        icon="logout"
        action={action}
        disabled={pending}
      />
      {state.message && <p role="alert">{state.message}</p>}
    </div>
  );
}
