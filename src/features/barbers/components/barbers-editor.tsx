"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { Icon } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";
import { ResultMessage } from "@/shared/components/result-message";
import { MANY_BARBERS, MAX_BARBERS, type Barber } from "../domain/barber";
import { changeBarber } from "../server/actions";
import { BarberCard } from "./barber-card";

export function BarbersEditor({ barbers, thisYear }: { barbers: Barber[]; thisYear: number }) {
  const [state, action, pending] = useActionState(changeBarber, {});
  return (
    <>
      <p>
        Se ven en el inicio, en este orden. Es solo una presentación: los clientes siguen reservando
        un día, no un barbero.
      </p>
      {barbers.length >= MAX_BARBERS ? (
        <p>{MANY_BARBERS}</p>
      ) : (
        <p>
          <Link className="button" href="/admin/barbers/new">
            <Icon name="user" />
            Agregar un barbero
          </Link>
        </p>
      )}
      <ResultMessage state={state} />
      {barbers.length === 0 && (
        <p>Todavía no hay barberos. Hasta que agregues uno, el inicio no muestra este apartado.</p>
      )}
      <ul className="barbers admin">
        {barbers.map((barber, index) => {
          const { id, name, visible } = barber;
          return (
            <li key={id}>
              <BarberCard barber={barber} thisYear={thisYear} heading="h2" />
              <p>
                <span className={visible ? "badge confirmed" : "badge"}>
                  {visible ? "Se ve en el inicio" : "Oculto"}
                </span>
              </p>
              <form action={action}>
                <input type="hidden" name="id" value={id} />
                <button
                  name="change"
                  value="earlier"
                  className="secondary"
                  disabled={pending || index === 0}
                  aria-label={`Mover antes: ${name}`}
                >
                  Mover antes
                </button>
                <button
                  name="change"
                  value="later"
                  className="secondary"
                  disabled={pending || index === barbers.length - 1}
                  aria-label={`Mover después: ${name}`}
                >
                  Mover después
                </button>
                <button
                  name="change"
                  value={visible ? "hide" : "show"}
                  className="secondary"
                  disabled={pending}
                  aria-label={`${visible ? "Ocultar" : "Mostrar"}: ${name}`}
                >
                  {visible ? "Ocultar" : "Mostrar"}
                </button>
                <Link
                  className="button quiet"
                  href={`/admin/barbers/${id}`}
                  aria-label={`Editar: ${name}`}
                >
                  Editar
                </Link>
              </form>
              <ConfirmButton
                label="Borrar"
                name={`Borrar a ${name}`}
                warning="Se borran sus datos y su foto. Si solo quieres que deje de verse, ocúltalo."
                tone="danger"
                action={action}
                disabled={pending}
              >
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="change" value="delete" />
              </ConfirmButton>
            </li>
          );
        })}
      </ul>
    </>
  );
}
