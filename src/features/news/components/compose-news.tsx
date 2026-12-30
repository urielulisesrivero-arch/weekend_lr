"use client";

import { useActionState, useEffect, useState } from "react";
import { Field } from "@/shared/components/field";
import { PhotoField, type ChosenPhoto } from "@/shared/components/photo-field";
import { NAME_PLACEHOLDER, sendLabel } from "../domain/message";
import { NEWS_PHOTO } from "../domain/photo";
import { composeNews, type ComposeState } from "../server/send-actions";
import { NewsPhoto } from "./news-photo";

export function ComposeNews({ ready }: { ready: boolean }) {
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [state, action, pending] = useActionState(
    async (previous: ComposeState, formData: FormData) => {
      if (photo && formData.get("intent") === "send") formData.set("photo", photo.file);
      const next = await composeNews(previous, formData);
      // Without values the form starts again, because the message was sent.
      if (!next.values) setPhoto(null);
      return next;
    },
    {},
  );
  // The browser keeps the photo in memory until its address is released.
  const photoUrl = photo?.url;
  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);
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
        {photo && <NewsPhoto url={photo.url} alt={photo.alt} />}
        <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{preview.footer}</p>
        <input type="hidden" name="id" value={preview.id} />
        <input type="hidden" name="subject" value={values?.subject} />
        <input type="hidden" name="body" value={values?.body} />
        {photo && <input type="hidden" name="photoAlt" value={photo.alt} />}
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
      <PhotoField
        legend="Foto (opcional)"
        help="Va debajo del texto. Cuando envías el mensaje, cualquiera que tenga su dirección puede ver la foto. Si aparecen personas, pídeles permiso antes."
        altHelp="Lo leen las personas que no ven la foto, o que no cargan las imágenes del correo."
        limits={NEWS_PHOTO}
        preview={photo && <NewsPhoto url={photo.url} alt="La foto que elegiste" />}
        photo={photo}
        onChange={setPhoto}
        preparing={preparing}
        onPreparing={setPreparing}
        disabled={pending}
        altErrors={errors?.photoAlt}
      />
      <button disabled={pending || preparing}>Ver vista previa</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
