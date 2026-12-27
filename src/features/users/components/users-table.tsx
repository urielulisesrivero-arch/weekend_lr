"use client";

import { useActionState } from "react";
import { Link } from "@/shared/components/link";
import { ResultMessage } from "@/shared/components/result-message";
import { setUserActive } from "../server/actions";
import type { UserRow } from "../server/list-users";
import { BirthDateForm } from "./birth-date-form";
import { PhoneLink } from "./phone-link";
import { StatusButton } from "./status-button";

type Props = {
  users: UserRow[];
  currentUserId: string;
  /** Shown when there are no users. */
  empty: string;
};

export function UsersTable({ users, currentUserId, empty }: Props) {
  const [state, action, pending] = useActionState(setUserActive, {});
  if (users.length === 0) {
    return (
      <>
        <ResultMessage state={state} />
        <p>{empty}</p>
      </>
    );
  }
  return (
    <>
      <ResultMessage state={state} />
      {/* Wide tables scroll on their own, so the page still fits on a phone. */}
      <div role="region" aria-label="Usuarios" tabIndex={0} style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Teléfono</th>
              <th scope="col">Correo</th>
              <th scope="col">Nacimiento</th>
              <th scope="col">Rol</th>
              <th scope="col">Estado</th>
              <th scope="col">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.full_name}</td>
                <td>
                  <PhoneLink customer={user} />
                </td>
                <td>{user.email}</td>
                <td>
                  <BirthDateForm userId={user.id} email={user.email} birthDate={user.birth_date} />
                </td>
                <td>{user.role === "admin" ? "Admin" : "Usuario"}</td>
                <td>{user.active ? "Activo" : "De baja"}</td>
                <td>
                  <Link
                    href={`/admin/users/${user.id}`}
                    aria-label={`Saldo y notas de ${user.email}`}
                  >
                    Saldo y notas
                  </Link>
                  {user.id !== currentUserId && (
                    <StatusButton user={user} action={action} disabled={pending} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
