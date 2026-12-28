"use client";

import { useState } from "react";
import type { ScheduleState } from "../server/actions";

type Props = {
  state: ScheduleState;
  action: (formData: FormData) => void;
  pending: boolean;
  /** The button that accepts it. */
  accept?: string;
};

/** Asks before closing days with bookings. It sends the same values again, with the answer. */
export function ClosingWarning({ state, action, pending, accept = "Sí, continuar" }: Props) {
  const [dismissed, setDismissed] = useState<ScheduleState>();
  if (!state.closing || state === dismissed) return null;
  return (
    <form action={action} aria-label="Confirmar el cierre">
      {Object.entries(state.values ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="accepted" value={state.closing.token} />
      <p role="alert">{state.closing.warning}</p>
      <p className="actions">
        <button type="button" onClick={() => setDismissed(state)}>
          Volver
        </button>
        <button disabled={pending}>{accept}</button>
      </p>
    </form>
  );
}
