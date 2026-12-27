"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { eraseCustomer } from "../server/actions";

/** Deletes the personal data of a customer who asked for it. */
export function EraseForm({ customer }: { customer: { id: string; email: string } }) {
  const [state, action, pending] = useActionState(eraseCustomer.bind(null, customer.id), {});
  return (
    <>
      {state.message && <p role="alert">{state.message}</p>}
      <ConfirmButton
        label="Eliminar sus datos"
        // Two customers can share a name, but not an email.
        name={`Eliminar sus datos: ${customer.email}`}
        warning="Se borran su cuenta, sus puntos, su saldo con las notas y sus comprobantes. Sus turnos quedan en el historial y en las estadísticas, sin su nombre."
        action={action}
        disabled={pending}
      >
        {null}
      </ConfirmButton>
    </>
  );
}
