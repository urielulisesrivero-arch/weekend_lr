"use client";

import { useActionState } from "react";
import { setBookingAlerts } from "../server/actions";

/** Only for admins. */
export function BookingAlertsForm({ enabled }: { enabled: boolean }) {
  const [state, action, pending] = useActionState(setBookingAlerts.bind(null, !enabled), {});
  return (
    <form action={action} aria-labelledby="alerts-title">
      <h2 id="alerts-title">Avisos de turnos nuevos, cambiados y cancelados</h2>
      <p>También te escribimos a la mañana si llegó el día de un turno y nadie lo confirmó.</p>
      <p role="status">{enabled ? "Los recibes por correo." : "No los recibes."}</p>
      <button disabled={pending}>
        {enabled ? "Dejar de recibir los avisos" : "Quiero recibir los avisos"}
      </button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
