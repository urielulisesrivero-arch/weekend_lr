"use client";

import { startTransition, useActionState } from "react";
import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { reviewMissionRequest } from "../server/actions";
import type { MissionRequest } from "../server/list-missions";

export function MissionRequests({ requests }: { requests: MissionRequest[] }) {
  const [state, review, pending] = useActionState(reviewMissionRequest, {});
  return (
    <>
      <h2>Para aprobar</h2>
      {requests.length === 0 ? (
        <p>No hay pedidos por responder.</p>
      ) : (
        <>
          <p>
            Las respuestas no se pueden deshacer. Si rechazas, el cliente puede volver a pedirlo.
          </p>
          <ul>
            {requests.map(({ id, points, created_at, mission, customer }) => (
              <li key={id}>
                <strong>{customer.full_name}</strong> ({customer.phone}): {mission.name}, {points}{" "}
                puntos. Avisó el {formatDate(shopToday(new Date(created_at)))}.{" "}
                {[true, false].map((approve) => (
                  <button
                    key={String(approve)}
                    type="button"
                    disabled={pending}
                    aria-label={`${approve ? "Aprobar" : "Rechazar"} a ${customer.full_name}: ${mission.name}`}
                    onClick={() => startTransition(() => review({ id, approve }))}
                  >
                    {approve ? "Aprobar" : "Rechazar"}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </>
  );
}
