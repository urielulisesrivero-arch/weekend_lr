"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { Icon } from "@/shared/components/icon";
import { saveCustomer } from "../server/actions";

type Props = {
  /** Null to add one. */
  customer: {
    id: string;
    full_name: string;
    phone: string | null;
    birth_date: string | null;
  } | null;
};

/** The data of a customer who does not use the site, written by an admin. */
export function CustomerForm({ customer }: Props) {
  const [state, action, pending] = useActionState(
    saveCustomer.bind(null, customer?.id ?? null),
    {},
  );
  const { errors, values } = state;
  return (
    <form action={action} aria-label="Datos del cliente">
      <Field
        label="Nombre y apellido"
        name="fullName"
        autoComplete="off"
        required
        defaultValue={values?.fullName ?? customer?.full_name}
        errors={errors?.fullName}
      />
      <Field
        label="Teléfono (opcional)"
        name="phone"
        type="tel"
        autoComplete="off"
        defaultValue={values?.phone ?? customer?.phone ?? ""}
        errors={errors?.phone}
      />
      <Field
        label="Fecha de nacimiento (opcional, para el descuento de cumpleaños)"
        name="birthDate"
        type="date"
        defaultValue={values?.birthDate ?? customer?.birth_date ?? ""}
        errors={errors?.birthDate}
      />
      <button disabled={pending}>
        <Icon name="check" />
        {customer ? "Guardar datos" : "Agregar cliente"}
      </button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
