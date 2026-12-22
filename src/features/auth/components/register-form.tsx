"use client";

import { useActionState } from "react";
import { PhoneConfirmedForm } from "@/features/users/components/phone-confirmed-form";
import { Field } from "@/shared/components/field";
import { register } from "../server/actions";

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, {});
  const { errors, values } = state;
  return (
    <PhoneConfirmedForm
      action={action}
      state={state}
      pending={pending}
      submitLabel="Crear cuenta"
      before={
        <Field
          label="Nombre y apellido completos"
          name="fullName"
          autoComplete="name"
          required
          defaultValue={values?.fullName}
          errors={errors?.fullName}
        />
      }
      after={
        <>
          <Field
            label="Correo electrónico"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={values?.email}
            errors={errors?.email}
          />
          <Field
            label="Fecha de nacimiento"
            name="birthDate"
            type="date"
            autoComplete="bday"
            required
            defaultValue={values?.birthDate}
            errors={errors?.birthDate}
          />
          <Field
            label="Contraseña (mínimo 8 caracteres)"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            errors={errors?.password}
          />
        </>
      }
    />
  );
}
