"use client";

import { useActionState, useState } from "react";
import { parsePhone } from "@/features/users/domain/phone";
import { Field } from "@/shared/components/field";
import type { ShopSettings } from "../domain/settings";
import { saveSettings, type SettingsState } from "../server/actions";
import { ConfirmChanges } from "./confirm-changes";

export function SettingsForm({ settings }: { settings: ShopSettings }) {
  const [state, action, pending] = useActionState(saveSettings, {});
  // What was asked is about what was sent, so it goes away when the form changes.
  const [dismissed, setDismissed] = useState<SettingsState>();
  const dismiss = () => setDismissed(state);
  const { errors, values } = state;
  return (
    <>
      <form action={action} onChange={dismiss} aria-label="Datos de pago y contacto">
        <p>Los clientes ven estos datos. Si dejas uno vacío, no se muestra.</p>
        <Field
          label="Alias"
          name="transfer_alias"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          defaultValue={values?.transfer_alias ?? settings.transfer_alias}
          errors={errors?.transfer_alias}
        />
        <Field
          label="CVU"
          name="cvu"
          inputMode="numeric"
          autoComplete="off"
          defaultValue={values?.cvu ?? settings.cvu}
          errors={errors?.cvu}
        />
        <Field
          label="Titular de la cuenta"
          name="account_holder"
          autoComplete="off"
          maxLength={120}
          defaultValue={values?.account_holder ?? settings.account_holder}
          errors={errors?.account_holder}
        />
        <Field
          label="Link de Mercado Pago"
          name="mercado_pago_url"
          inputMode="url"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          defaultValue={values?.mercado_pago_url ?? settings.mercado_pago_url}
          errors={errors?.mercado_pago_url}
        />
        <Field
          label="WhatsApp (con código de área)"
          name="whatsapp"
          type="tel"
          autoComplete="off"
          defaultValue={values?.whatsapp ?? parsePhone(settings.whatsapp)?.display}
          errors={errors?.whatsapp}
        />
        <button disabled={pending}>Guardar cambios</button>
        {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
      </form>
      {state !== dismissed && <ConfirmChanges {...{ state, action, pending }} onBack={dismiss} />}
    </>
  );
}
