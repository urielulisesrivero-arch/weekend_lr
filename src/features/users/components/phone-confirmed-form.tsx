"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Field } from "@/shared/components/field";
import { Icon } from "@/shared/components/icon";
import type { FormState } from "@/shared/lib/form-state";
import { parsePhone } from "../domain/phone";

type Props = {
  action: (formData: FormData) => void;
  state: FormState;
  pending: boolean;
  submitLabel: string;
  defaultPhone?: string;
  before?: ReactNode;
  after?: ReactNode;
};

/** A form with a phone field that asks the person to check the number before sending it. */
export function PhoneConfirmedForm(props: Props) {
  const { action, state, pending, submitLabel, defaultPhone, before, after } = props;
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const confirmed = useRef(false);
  const [phoneToCheck, setPhoneToCheck] = useState("");
  const [phoneError, setPhoneError] = useState<string>();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmed.current) return;
    event.preventDefault();
    const phone = parsePhone(String(new FormData(event.currentTarget).get("phone") ?? ""));
    if (!phone) {
      setPhoneError("Ese número no es válido. Revisa el código de área y los dígitos.");
      form.current?.querySelector<HTMLInputElement>("#phone")?.focus();
      return;
    }
    setPhoneError(undefined);
    setPhoneToCheck(phone.display);
    dialog.current?.showModal();
  }

  function confirm() {
    dialog.current?.close();
    confirmed.current = true;
    form.current?.requestSubmit();
    // The next time asks again, even if this one was not sent.
    confirmed.current = false;
  }

  return (
    <form ref={form} action={action} onSubmit={handleSubmit}>
      {before}
      <Field
        label="Teléfono (con código de área)"
        name="phone"
        type="tel"
        autoComplete="tel"
        required
        defaultValue={state.values?.phone ?? defaultPhone}
        errors={phoneError ? [phoneError] : state.errors?.phone}
      />
      {after}
      <button disabled={pending}>
        <Icon name="check" />
        {submitLabel}
      </button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
      <dialog ref={dialog} aria-labelledby="phone-check-title">
        <h2 id="phone-check-title">¿Este es tu número?</h2>
        <p>
          <strong>{phoneToCheck}</strong>
        </p>
        <p>Lo usaremos para avisarte si hay algún inconveniente con tu turno.</p>
        <button type="button" onClick={confirm}>
          Sí, es correcto
        </button>{" "}
        <button type="button" onClick={() => dialog.current?.close()}>
          Corregir
        </button>
      </dialog>
    </form>
  );
}
