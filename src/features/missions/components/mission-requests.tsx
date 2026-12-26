"use client";

import { startTransition, useActionState } from "react";
import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { PhoneLink } from "@/features/users/components/phone-link";
import { ResultMessage } from "@/shared/components/result-message";
import { reviewMissionRequest } from "../server/actions";
import type { MissionRequest } from "../server/list-missions";

export function MissionRequests({ requests }: { requests: MissionRequest[] }) {
  const [state, review, pending] = useActionState(reviewMissionRequest, {});
  return (
    <div>
      <h2>Para aprobar</h2>
      <ResultMessage state={state} />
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
                <p>
                  <strong>{customer.full_name}</strong>, <PhoneLink customer={customer} />:{" "}
                  {mission.name}, {points} puntos. Avisó el{" "}
                  {formatDate(shopToday(new Date(created_at)))}.
                </p>
                <div className="actions">
                  {[true, false].map((approve) => (
                    <button
                      key={String(approve)}
                      type="button"
                      className={approve ? "primary" : undefined}
                      disabled={pending}
                      aria-label={`${approve ? "Aprobar" : "Rechazar"} a ${customer.full_name}: ${mission.name}`}
                      onClick={() => startTransition(() => review({ id, approve }))}
                    >
                      {approve ? "Aprobar" : "Rechazar"}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
