"use client";

import { useId, useRef } from "react";
import { REVIEW_ACTIONS, type ReviewStatus } from "../domain/review";

type Props = {
  bookingId: string;
  status: ReviewStatus;
  /** Names the booking, for example "el turno de Ana del Jueves 24/12/2026". */
  title: string;
  action: (formData: FormData) => void;
  disabled: boolean;
};

/** Changes the status of a booking. Asks first when the change has a warning. */
export function ReviewButton({ bookingId, status, title, action, disabled }: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const { label, warning } = REVIEW_ACTIONS[status];
  const name = `${label}: ${title}`;
  const fields = (
    <>
      <input type="hidden" name="id" value={bookingId} />
      <input type="hidden" name="status" value={status} />
    </>
  );
  if (!warning) {
    return (
      <form action={action}>
        {fields}
        <button disabled={disabled} aria-label={name}>
          {label}
        </button>
      </form>
    );
  }
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label={name}
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>{" "}
      <dialog ref={dialog} aria-labelledby={titleId}>
        <h3 id={titleId}>{name}</h3>
        <p>{warning} No se puede deshacer.</p>
        <form action={action} onSubmit={() => dialog.current?.close()}>
          {fields}
          <button disabled={disabled}>Sí, continuar</button>{" "}
          <button type="button" onClick={() => dialog.current?.close()}>
            Volver
          </button>
        </form>
      </dialog>
    </>
  );
}
