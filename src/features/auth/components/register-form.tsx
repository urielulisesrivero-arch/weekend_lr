"use client";

import { useActionState, useState } from "react";
import { PhoneConfirmedForm } from "@/features/users/components/phone-confirmed-form";
import { Field } from "@/shared/components/field";
import { PasswordField } from "@/shared/components/password-field";
import { register, type AuthState } from "../server/actions";
import { useCaptcha } from "./captcha";
import { ConfirmEmailForm } from "./confirm-email-form";

export function RegisterForm({ next }: { next?: string }) {
  // Kept to send it again with the code. See confirmAccount.
  const [registration, setRegistration] = useState<FormData>();
  const [state, action, pending] = useActionState((previous: AuthState, formData: FormData) => {
    setRegistration(formData);
    return register(previous, formData);
  }, {});
  const captcha = useCaptcha(state);
  const [corrected, setCorrected] = useState<AuthState>();
  const { errors, values } = state;
  if (state.confirmEmail && state !== corrected) {
    return (
      <ConfirmEmailForm
        email={state.confirmEmail}
        next={next}
        registration={registration}
        onCorrect={() => setCorrected(state)}
      />
    );
  }
  return (
    <PhoneConfirmedForm
      action={action}
      state={state}
      pending={pending || !captcha.ready}
      submitLabel="Crear cuenta"
      before={
        <>
          {next && <input type="hidden" name="next" value={next} />}
          <Field
            label="Nombre y apellido completos"
            name="fullName"
            autoComplete="name"
            required
            defaultValue={values?.fullName}
            errors={errors?.fullName}
          />
        </>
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
          <PasswordField
            label="Contraseña (mínimo 8 caracteres)"
            name="password"
            autoComplete="new-password"
            minLength={8}
            required
            errors={errors?.password}
          />
          <p>
            <input
              id="acceptsNews"
              name="acceptsNews"
              type="checkbox"
              defaultChecked={values?.acceptsNews === "on"}
            />{" "}
            <label htmlFor="acceptsNews">Quiero recibir novedades y promociones</label>
          </p>
          {captcha.field}
        </>
      }
    />
  );
}
