"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { updateContact } from "../server/actions";
import { PhoneConfirmedForm } from "./phone-confirmed-form";

export function ContactForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [state, action, pending] = useActionState(updateContact, {});
  return (
    <PhoneConfirmedForm
      action={action}
      state={state}
      pending={pending}
      submitLabel="Guardar cambios"
      defaultPhone={phone}
      before={
        <Field
          label="Nombre y apellido completos"
          name="fullName"
          autoComplete="name"
          required
          defaultValue={state.values?.fullName ?? fullName}
          errors={state.errors?.fullName}
        />
      }
    />
  );
}
