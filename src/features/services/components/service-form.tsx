"use client";

import { useActionState, useId } from "react";
import { Field } from "@/shared/components/field";
import { formatPesos } from "../domain/price";
import { saveService } from "../server/actions";
import type { Service } from "../server/list-services";

/** Edits a service, or adds one when none is given. */
export function ServiceForm({ service }: { service?: Service }) {
  const id = useId();
  const [state, action, pending] = useActionState(saveService.bind(null, service?.id ?? null), {});
  const { errors, values } = state;
  return (
    <form action={action} aria-label={service ? `Editar ${service.name}` : "Agregar servicio"}>
      <div className="fields">
        <Field
          id={`${id}-name`}
          label="Nombre"
          name="name"
          required
          maxLength={60}
          defaultValue={values?.name ?? service?.name}
          errors={errors?.name}
        />
        <Field
          id={`${id}-price`}
          label="Precio en pesos"
          name="price"
          inputMode="numeric"
          required
          defaultValue={values?.price ?? (service && formatPesos(service.price_cents))}
          errors={errors?.price}
        />
        <Field
          id={`${id}-points`}
          label="Puntos que suma"
          name="points"
          inputMode="numeric"
          required
          defaultValue={values?.points ?? service?.points}
          errors={errors?.points}
        />
      </div>
      <button disabled={pending}>{service ? "Guardar cambios" : "Agregar servicio"}</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
