"use client";

import { startTransition, useActionState } from "react";
import { ResultMessage } from "@/shared/components/result-message";
import { PERIOD_LABELS } from "../domain/mission";
import { requestMission } from "../server/actions";
import type { MyMission } from "../server/list-missions";

export function MissionList({ missions }: { missions: MyMission[] }) {
  const [state, request, pending] = useActionState(requestMission, {});
  return (
    // The message stays in view only while this list is on the screen.
    <div>
      <ResultMessage state={state} />
      <ul className="rows">
        {missions.map((mission) => (
          <li key={mission.id}>
            <span>
              <strong>{mission.name}</strong>: {mission.points} puntos.{" "}
              {PERIOD_LABELS[mission.period]}.
            </span>{" "}
            {mission.completed ? (
              <span className="badge confirmed">¡Cumplida!</span>
            ) : mission.goal !== null ? (
              <span>
                Llevas {mission.progress} de {mission.goal}{" "}
                {mission.goal === 1 ? "turno" : "turnos"}.
              </span>
            ) : mission.requested ? (
              <span className="badge pending">El local la está revisando.</span>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={pending}
                aria-label={`Ya la cumplí: ${mission.name}`}
                onClick={() => startTransition(() => request(mission.id))}
              >
                Ya la cumplí
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
