"use client";

import { useState, type ChangeEvent } from "react";
import { Field } from "@/shared/components/field";
import {
  checkPhotoFile,
  fitPhoto,
  HEAVY_PHOTO,
  PHOTO_MAX_BYTES,
  UNREADABLE_PHOTO,
} from "../domain/photo";
import { NewsPhoto } from "./news-photo";

/** A photo that is ready to send, its address in this browser, and what it shows. */
export type ChosenPhoto = { file: Blob; url: string; alt: string };

/**
 * Makes the photo smaller. Drawing it again also leaves out what phones save in the file, such as
 * the place where it was taken. Returns what is wrong when it cannot.
 */
async function preparePhoto(file: File): Promise<Blob | string> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) return UNREADABLE_PHOTO;
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fitPhoto(image));
  const context = canvas.getContext("2d");
  if (!context) return UNREADABLE_PHOTO;
  // JPEG has no transparency, and would show it in black.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  for (const quality of [0.85, 0.7, 0.5, 0.3]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  return HEAVY_PHOTO;
}

type Props = {
  photo: ChosenPhoto | null;
  onChange: (photo: ChosenPhoto | null) => void;
  altErrors?: string[];
};

/** Nothing leaves the browser until the admin sends the message. */
export function PhotoField({ photo, onChange, altErrors }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    let problem = checkPhotoFile(file);
    if (!problem) {
      const prepared = await preparePhoto(file);
      if (typeof prepared === "string") problem = prepared;
      else onChange({ file: prepared, url: URL.createObjectURL(prepared), alt: "" });
    }
    setError(problem);
    // Browsers ignore choosing the same file again unless the field is empty.
    input.value = "";
  }

  return (
    <fieldset>
      <legend>Foto (opcional)</legend>
      <p id="photo-help">
        Va debajo del texto. Cuando envías el mensaje, cualquiera que tenga su dirección puede ver
        la foto. Si aparecen personas, pídeles permiso antes.
      </p>
      {photo && <NewsPhoto url={photo.url} alt="La foto que elegiste" />}
      <p>
        <label htmlFor="photo">{photo ? "Cambiar la foto" : "Elegir una foto"}</label>
        <br />
        <input
          id="photo"
          type="file"
          accept="image/*"
          onChange={choose}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "photo-help photo-error" : "photo-help"}
        />
        {error && (
          <span id="photo-error" role="alert">
            {error}
          </span>
        )}
      </p>
      {photo && (
        <>
          <Field
            label="Qué se ve en la foto"
            name="photoAlt"
            required
            maxLength={200}
            autoComplete="off"
            placeholder="Por ejemplo: un corte degradado visto de costado"
            value={photo.alt}
            onChange={(event) => onChange({ ...photo, alt: event.target.value })}
            errors={altErrors}
          />
          <p>Lo leen las personas que no ven la foto, o que no cargan las imágenes del correo.</p>
          <button type="button" className="secondary" onClick={() => onChange(null)}>
            Quitar la foto
          </button>
        </>
      )}
    </fieldset>
  );
}
