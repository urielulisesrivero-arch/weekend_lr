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

const COLUMNS = ["Nombre", "Teléfono", "Correo", "Nacimiento", "Rol", "Estado", "Acciones"];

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
      {/* On a phone, each user is a card. The roles keep it a table for screen readers. */}
      <div role="region" aria-label="Usuarios" tabIndex={0} style={{ overflowX: "auto" }}>
        <table className="cards" role="table">
          <thead role="rowgroup">
            <tr role="row">
              {COLUMNS.map((column) => (
                <th key={column} scope="col" role="columnheader">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {users.map((user) => (
              <tr key={user.id} role="row">
                <td role="cell">{user.full_name}</td>
                <td role="cell" data-label="Teléfono">
                  <PhoneLink customer={user} />
                </td>
                <td role="cell" data-label="Correo">
                  {user.email}
                </td>
                <td role="cell">
                  <BirthDateForm userId={user.id} email={user.email} birthDate={user.birth_date} />
                </td>
                <td role="cell" data-label="Rol">
                  {user.role === "admin" ? "Admin" : "Usuario"}
                </td>
                <td role="cell" data-label="Estado">
                  {user.active ? "Activo" : "De baja"}
                </td>
                <td role="cell">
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
