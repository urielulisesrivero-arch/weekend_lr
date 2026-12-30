"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { eraseWarning } from "../domain/erase";
import { eraseCustomer } from "../server/actions";

type Props = { customer: { id: string; email: string | null; full_name: string; balance: number } };

/** Deletes the personal data of a customer who asked for it. */
export function EraseForm({ customer }: Props) {
  const [state, action, pending] = useActionState(eraseCustomer.bind(null, customer.id), {});
  return (
    <>
      {state.message && <p role="alert">{state.message}</p>}
      <ConfirmButton
        label="Eliminar sus datos"
        // Two customers can share a name, but not an email.
        name={`Eliminar sus datos: ${customer.email ?? customer.full_name}`}
        warning={eraseWarning(customer.balance)}
        action={action}
        disabled={pending}
      />
    </>
  );
}
