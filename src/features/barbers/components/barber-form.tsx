"use client";

import { useActionState, useEffect, useState } from "react";
import { Field } from "@/shared/components/field";
import { PhotoField, type ChosenPhoto } from "@/shared/components/photo-field";
import type { FormState } from "@/shared/lib/form-state";
import { BARBER_PHOTO, type Barber } from "../domain/barber";
import { saveBarber } from "../server/actions";

const showPhoto = (url: string, alt: string) => (
  <div className="barber-photo">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={url} alt={alt} />
  </div>
);

/** Changes a barber, or adds one when none is given. */
export function BarberForm({ barber }: { barber?: Barber }) {
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [saved, setSaved] = useState(barber?.photo ?? null);
  const [state, action, pending] = useActionState((previous: FormState, formData: FormData) => {
    if (photo) formData.set("photo", photo.file);
    else if (barber?.photo && !saved) formData.set("remove_photo", "true");
    return saveBarber(barber?.id ?? null, previous, formData);
  }, {});
  // The browser keeps the photo in memory until its address is released.
  const photoUrl = photo?.url;
  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);
  const { errors, values } = state;
  return (
    <form action={action} aria-label={barber ? `Editar a ${barber.name}` : "Agregar un barbero"}>
      <p className="note">
        <span>
          <strong>Estos datos son públicos.</strong> Los ve cualquiera que entre a la página. Pídele
          permiso al barbero antes de cargar sus datos y su foto. Si después te pide que los saques,
          bórralos aquí.
        </span>
      </p>
      <Field
        label="Nombre"
        name="name"
        required
        maxLength={60}
        autoComplete="off"
        defaultValue={values?.name ?? barber?.name}
        errors={errors?.name}
      />
      <p>Todo lo que sigue es opcional.</p>
      <Field
        label="Especialidad"
        name="specialty"
        maxLength={80}
        autoComplete="off"
        placeholder="Por ejemplo: degradados y barba"
        defaultValue={values?.specialty ?? barber?.specialty ?? ""}
        errors={errors?.specialty}
      />
      <Field
        label="Días y horarios"
        name="hours"
        maxLength={120}
        autoComplete="off"
        placeholder="Por ejemplo: martes a viernes, de 17:00 a 22:00"
        defaultValue={values?.hours ?? barber?.hours ?? ""}
        errors={errors?.hours}
      />
      <Field
        label="Barbero desde el año"
        name="since_year"
        inputMode="numeric"
        maxLength={4}
        autoComplete="off"
        placeholder="Por ejemplo: 2015"
        defaultValue={values?.since_year ?? barber?.since_year ?? ""}
        errors={errors?.since_year}
      />
      <p>Con ese año, la página dice cuántos años de experiencia tiene.</p>
      <p>
        <label htmlFor="bio">Recorrido</label>
        <br />
        <textarea
          id="bio"
          name="bio"
          rows={5}
          maxLength={600}
          placeholder="Dónde aprendió, dónde trabajó y qué le gusta hacer."
          defaultValue={values?.bio ?? barber?.bio ?? ""}
          aria-invalid={errors?.bio ? true : undefined}
          aria-describedby={errors?.bio ? "bio-error" : undefined}
        />
        {errors?.bio && (
          <span id="bio-error" role="alert">
            {errors.bio[0]}
          </span>
        )}
      </p>
      <Field
        label="Instagram"
        name="instagram"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder="Por ejemplo: @weekend_lr"
        defaultValue={values?.instagram ?? barber?.instagram ?? ""}
        errors={errors?.instagram}
      />
      {saved && !photo && (
        <div className="current-photo">
          {showPhoto(saved, "La foto que se ve ahora")}
          <button
            type="button"
            className="secondary"
            disabled={pending || preparing}
            onClick={() => setSaved(null)}
          >
            Quitar la foto actual
          </button>
        </div>
      )}
      <PhotoField
        legend="Foto"
        help="Quedan mejor las verticales, con la cara arriba."
        limits={BARBER_PHOTO}
        photo={photo}
        onChange={setPhoto}
        preview={photo && showPhoto(photo.url, "La foto que elegiste")}
        preparing={preparing}
        onPreparing={setPreparing}
        disabled={pending}
      />
      <button disabled={pending || preparing}>
        {pending ? "Un momento…" : barber ? "Guardar cambios" : "Agregar al inicio"}
      </button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
