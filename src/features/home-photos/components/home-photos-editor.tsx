"use client";

import { useActionState } from "react";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { ResultMessage } from "@/shared/components/result-message";
import { MANY_HOME_PHOTOS, MAX_HOME_PHOTOS } from "../domain/home-photo";
import { changeHomePhoto } from "../server/actions";
import type { HomePhoto } from "../server/list-home-photos";
import { AddHomePhoto } from "./add-home-photo";

export function HomePhotosEditor({ photos }: { photos: HomePhoto[] }) {
  const [state, action, pending] = useActionState(changeHomePhoto, {});
  return (
    <>
      <p>
        Se ven en la página principal, en este orden. Puedes tener hasta {MAX_HOME_PHOTOS}. Si no
        hay ninguna, esa parte no aparece.
      </p>
      {photos.length < MAX_HOME_PHOTOS ? <AddHomePhoto /> : <p>{MANY_HOME_PHOTOS}</p>}
      <h2>Fotos que se ven ahora</h2>
      <ResultMessage state={state} />
      {photos.length === 0 && <p>Todavía no hay fotos.</p>}
      <ul className="photos editable">
        {photos.map(({ id, url, alt }, index) => (
          <li key={id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" loading="lazy" />
            <p>{alt}</p>
            <form action={action}>
              <input type="hidden" name="id" value={id} />
              <button
                name="change"
                value="earlier"
                className="secondary"
                disabled={pending || index === 0}
                aria-label={`Mover antes: ${alt}`}
              >
                Mover antes
              </button>{" "}
              <button
                name="change"
                value="later"
                className="secondary"
                disabled={pending || index === photos.length - 1}
                aria-label={`Mover después: ${alt}`}
              >
                Mover después
              </button>
            </form>
            <ConfirmButton
              label="Borrar"
              name={`Borrar la foto: ${alt}`}
              warning="Deja de verse en el inicio y se borra el archivo."
              tone="danger"
              action={action}
              disabled={pending}
            >
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="change" value="delete" />
            </ConfirmButton>
          </li>
        ))}
      </ul>
    </>
  );
}
