"use client";

import { useId, useRef, type ReactNode } from "react";

type Props = {
  label: string;
  /** Names the action and what it changes, for example "Cancelar: el turno del Jueves 24/12/2026". */
  name: string;
  warning: string;
  /** Leaves out the notice that there is no way back. */
  canUndo?: boolean;
  action: (formData: FormData) => void;
  disabled: boolean;
  /** The fields to send, if any. */
  children?: ReactNode;
};

/** Asks before a change that matters. */
export function ConfirmButton({
  label,
  name,
  warning,
  canUndo = false,
  action,
  disabled,
  children,
}: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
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
        <p>
          {warning}
          {!canUndo && " No se puede deshacer."}
        </p>
        <form action={action} onSubmit={() => dialog.current?.close()}>
          {children}
          <button disabled={disabled}>Sí, continuar</button>{" "}
          <button type="button" onClick={() => dialog.current?.close()}>
            Volver
          </button>
        </form>
      </dialog>
    </>
  );
}
