"use client";

import { useActionState } from "react";
import { Icon } from "@/shared/components/icon";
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
                <td role="cell">
                  {user.full_name}
                  {user.email === null && (
                    <>
                      <br />
                      <strong>{user.points} puntos</strong>
                    </>
                  )}
                </td>
                <td role="cell" data-label="Teléfono">
                  {user.phone ? <PhoneLink customer={user} /> : "Sin teléfono"}
                </td>
                <td role="cell" data-label="Correo">
                  {user.email ?? "Sin cuenta en la página"}
                </td>
                <td role="cell">
                  {user.email !== null && user.birth_date !== null && (
                    <BirthDateForm
                      userId={user.id}
                      email={user.email}
                      birthDate={user.birth_date}
                    />
                  )}
                </td>
                <td role="cell" data-label="Rol">
                  {user.role === "admin" ? "Admin" : "Usuario"}
                </td>
                <td role="cell" data-label="Estado">
                  <span className="badge">{user.active ? "Activo" : "De baja"}</span>
                </td>
                <td role="cell">
                  <Link
                    className="button quiet"
                    href={`/admin/users/${user.id}`}
                    aria-label={
                      user.email === null
                        ? `Cargar visita de ${user.full_name}`
                        : `Saldo y notas de ${user.email}`
                    }
                  >
                    <Icon name={user.email === null ? "check" : "wallet"} />
                    {user.email === null ? "Cargar visita" : "Saldo y notas"}
                  </Link>
                  {user.email !== null && user.id !== currentUserId && (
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
