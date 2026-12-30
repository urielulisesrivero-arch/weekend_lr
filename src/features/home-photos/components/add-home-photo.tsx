"use client";

import { useActionState, useEffect, useState } from "react";
import { PhotoField, type ChosenPhoto } from "@/shared/components/photo-field";
import type { FormState } from "@/shared/lib/form-state";
import { HOME_PHOTO, MANY_HOME_PHOTOS } from "../domain/home-photo";
import { addHomePhoto } from "../server/actions";

/** Without space for another one, it only says so, below the result of the last one. */
export function AddHomePhoto({ full }: { full: boolean }) {
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [state, action, pending] = useActionState(
    async (previous: FormState, formData: FormData) => {
      if (photo) formData.set("photo", photo.file);
      const next = await addHomePhoto(previous, formData);
      if (next.success) setPhoto(null);
      return next;
    },
    {},
  );
  // The browser keeps the photo in memory until its address is released.
  const photoUrl = photo?.url;
  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);
  const result = state.message && state.message !== MANY_HOME_PHOTOS && (
    <p role={state.success ? "status" : "alert"}>{state.message}</p>
  );
  if (full) {
    return (
      <>
        {result}
        <p>{MANY_HOME_PHOTOS}</p>
      </>
    );
  }
  return (
    <form action={action} aria-labelledby="add-photo-title">
      <h2 id="add-photo-title">Agregar una foto</h2>
      <PhotoField
        legend="Foto"
        help="Quedan mejor las horizontales. La ve cualquiera que entre a la página. Si aparecen personas, pídeles permiso antes. Si alguien te pide que la saques, bórrala aquí."
        altHelp="Lo leen las personas que no pueden ver la foto."
        limits={HOME_PHOTO}
        photo={photo}
        onChange={setPhoto}
        preview={
          photo && (
            <div className="photos">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="La foto que elegiste" />
            </div>
          )
        }
        preparing={preparing}
        onPreparing={setPreparing}
        disabled={pending}
        altErrors={state.errors?.photoAlt}
      />
      <button disabled={pending || preparing || !photo}>
        {pending ? "Un momento…" : "Agregar al inicio"}
      </button>
      {result}
    </form>
  );
}
