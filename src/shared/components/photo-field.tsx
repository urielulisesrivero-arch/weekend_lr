"use client";

import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  checkPhotoFile,
  fitPhoto,
  HEAVY_PHOTO,
  UNREADABLE_PHOTO,
  type PhotoLimits,
} from "@/shared/lib/photo";
import { Field } from "./field";

/** A photo that is ready to send, its address in this browser, and what it shows. */
export type ChosenPhoto = { file: Blob; url: string; alt: string };

/**
 * Makes the photo smaller. Drawing it again also leaves out what phones save in the file, such as
 * the place where it was taken. Returns what is wrong when it cannot.
 */
async function preparePhoto(file: File, limits: PhotoLimits): Promise<Blob | string> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) return UNREADABLE_PHOTO;
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fitPhoto(image, limits));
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
    if (blob && blob.size <= limits.maxBytes) return blob;
  }
  return HEAVY_PHOTO;
}

type Props = {
  legend: string;
  /** What happens with the photo, and who sees it. */
  help: string;
  /** Who reads the description. Without it, the page around the photo already says what it shows. */
  altHelp?: string;
  limits: PhotoLimits;
  /** Shows the photo that the admin chose. */
  preview: ReactNode;
  photo: ChosenPhoto | null;
  onChange: (photo: ChosenPhoto | null) => void;
  /** While the browser makes the photo smaller. The form cannot continue without it. */
  preparing: boolean;
  onPreparing: (preparing: boolean) => void;
  /** While the form is being sent. */
  disabled: boolean;
  altErrors?: string[];
};

/** Nothing leaves the browser until the admin sends the form. */
export function PhotoField({
  legend,
  help,
  altHelp,
  limits,
  preview,
  photo,
  onChange,
  preparing,
  onPreparing,
  disabled,
  altErrors,
}: Props) {
  const [error, setError] = useState<string | null>(null);
  const lastChoice = useRef(0);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const choice = ++lastChoice.current;
    const problem = checkPhotoFile(file);
    setError(problem);
    onPreparing(!problem);
    if (!problem) {
      const prepared = await preparePhoto(file, limits).catch(() => UNREADABLE_PHOTO);
      // The admin chose another one in the meantime.
      if (choice !== lastChoice.current) return;
      if (typeof prepared === "string") setError(prepared);
      else onChange({ file: prepared, url: URL.createObjectURL(prepared), alt: "" });
      onPreparing(false);
    }
    // Browsers ignore choosing the same file again unless the field is empty.
    input.value = "";
  }

  return (
    <fieldset>
      <legend>{legend}</legend>
      <p id="photo-help">{help}</p>
      {photo && preview}
      <p>
        <label htmlFor="photo">{photo ? "Cambiar la foto" : "Elegir una foto"}</label>
        <br />
        <input
          id="photo"
          type="file"
          accept="image/*"
          onChange={choose}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "photo-help photo-error" : "photo-help"}
        />
        {error && (
          <span id="photo-error" role="alert">
            {error}
          </span>
        )}
        {preparing && <span role="status">Preparando la foto…</span>}
      </p>
      {photo && (
        <>
          {altHelp && (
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
              <p>{altHelp}</p>
            </>
          )}
          <button
            type="button"
            className="secondary"
            disabled={preparing}
            onClick={() => {
              onChange(null);
              setError(null);
            }}
          >
            Quitar la foto
          </button>
        </>
      )}
    </fieldset>
  );
}
