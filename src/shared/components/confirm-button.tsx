"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";

/** Milliseconds. Enough for the second tap of a double tap, which can fall on the dialog. */
const DOUBLE_TAP = 500;

type Props = {
  label: string;
  /** Names the action and what it changes, for example "Cancelar: el turno del Jueves 24/12/2026". */
  name: string;
  warning: string;
  /** Leaves out the notice that there is no way back. */
  canUndo?: boolean;
  icon?: IconName;
  tone?: "danger" | "primary";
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
  icon,
  tone,
  action,
  disabled,
  children,
}: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [ready, setReady] = useState(false);
  function open() {
    setReady(false);
    dialog.current?.showModal();
    setTimeout(() => setReady(true), DOUBLE_TAP);
  }
  return (
    <>
      <button type="button" className={tone} disabled={disabled} aria-label={name} onClick={open}>
        {icon && <Icon name={icon} />}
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
          {/* The first button gets the focus, so it is the one that changes nothing. */}
          <button type="button" onClick={() => dialog.current?.close()}>
            Volver
          </button>{" "}
          <button disabled={disabled || !ready}>Sí, continuar</button>
        </form>
      </dialog>
    </>
  );
}
