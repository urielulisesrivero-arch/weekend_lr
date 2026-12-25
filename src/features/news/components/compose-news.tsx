"use client";

import { useActionState } from "react";
import { Field } from "@/shared/components/field";
import { NAME_PLACEHOLDER, sendLabel } from "../domain/message";
import { composeNews } from "../server/send-actions";

export function ComposeNews({ ready }: { ready: boolean }) {
  const [state, action, pending] = useActionState(composeNews, {});
  const { errors, values, preview } = state;
  if (preview) {
    return (
      <form action={action} aria-labelledby="preview-title">
        <h2 id="preview-title">Vista previa</h2>
        <p>Así lo recibe alguien que se llama Ana.</p>
        <p>
          <strong>{preview.subject}</strong>
        </p>
        <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{preview.text}</p>
        <input type="hidden" name="id" value={preview.id} />
        <input type="hidden" name="subject" value={values?.subject} />
        <input type="hidden" name="body" value={values?.body} />
        {preview.recipients === 0 && (
          <p role="status">Ningún cliente aceptó recibir novedades todavía.</p>
        )}
        <button name="intent" value="edit" disabled={pending}>
          Cambiar el mensaje
        </button>{" "}
        {ready && preview.recipients > 0 && (
          <button name="intent" value="send" disabled={pending}>
            {pending ? "Un momento…" : sendLabel(preview.recipients)}
          </button>
        )}
      </form>
    );
  }
  return (
    <form action={action} aria-labelledby="compose-title">
      <h2 id="compose-title">Mensaje nuevo</h2>
      <p>
        Le llega por correo a los clientes que aceptaron recibir novedades. Donde escribas{" "}
        {NAME_PLACEHOLDER}, cada uno ve su nombre.
      </p>
      <Field
        label="Asunto"
        name="subject"
        required
        maxLength={150}
        autoComplete="off"
        defaultValue={values?.subject}
        errors={errors?.subject}
      />
      <p>
        <label htmlFor="body">Mensaje</label>
        <br />
        <textarea
          id="body"
          name="body"
          rows={8}
          maxLength={5000}
          required
          defaultValue={values?.body}
          aria-invalid={errors?.body ? true : undefined}
          aria-describedby={errors?.body ? "body-error" : undefined}
        />
        {errors?.body && (
          <span id="body-error" role="alert">
            {errors.body[0]}
          </span>
        )}
      </p>
      <button disabled={pending}>Ver vista previa</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
