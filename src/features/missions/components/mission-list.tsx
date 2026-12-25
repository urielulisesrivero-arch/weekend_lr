"use client";

import { startTransition, useActionState } from "react";
import { PERIOD_LABELS } from "../domain/mission";
import { requestMission } from "../server/actions";
import type { MyMission } from "../server/list-missions";

export function MissionList({ missions }: { missions: MyMission[] }) {
  const [state, request, pending] = useActionState(requestMission, {});
  return (
    <>
      <ul>
        {missions.map((mission) => (
          <li key={mission.id}>
            <strong>{mission.name}</strong>: {mission.points} puntos.{" "}
            {PERIOD_LABELS[mission.period]}.{" "}
            {mission.completed ? (
              "¡Cumplida!"
            ) : mission.goal !== null ? (
              `Llevas ${mission.progress} de ${mission.goal} ${mission.goal === 1 ? "turno" : "turnos"}.`
            ) : mission.requested ? (
              "El local la está revisando."
            ) : (
              <button
                type="button"
                disabled={pending}
                aria-label={`Ya cumplí: ${mission.name}`}
                onClick={() => startTransition(() => request(mission.id))}
              >
                Ya la cumplí
              </button>
            )}
          </li>
        ))}
      </ul>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </>
  );
}
