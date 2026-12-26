"use client";

import { ConfirmButton } from "@/shared/components/confirm-button";
import type { UserRow } from "../server/list-users";

type Props = { user: UserRow; action: (formData: FormData) => void; disabled: boolean };

/** Deactivates an account, or activates it again. Asks only before the first one. */
export function StatusButton({ user, action, disabled }: Props) {
  const label = user.active ? "Dar de baja" : "Reactivar";
  const name = `${label}: ${user.full_name}`;
  const fields = (
    <>
      <input type="hidden" name="id" value={user.id} />
      <input type="hidden" name="name" value={user.full_name} />
      <input type="hidden" name="active" value={String(!user.active)} />
    </>
  );
  if (user.active) {
    return (
      <ConfirmButton
        {...{ label, name, action, disabled }}
        // Two customers can share a name, but not an email.
        warning={`La cuenta de ${user.email} no podrá entrar ni reservar turnos. No se borra nada: los turnos que ya reservó siguen en pie, y conserva sus puntos y su saldo. Puedes reactivarla después.`}
        canUndo
      >
        {fields}
      </ConfirmButton>
    );
  }
  return (
    <form action={action}>
      {fields}
      <button className="secondary" disabled={disabled} aria-label={name}>
        {label}
      </button>
    </form>
  );
}
