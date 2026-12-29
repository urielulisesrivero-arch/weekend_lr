"use client";

import { useActionState } from "react";
import { Comb } from "@/shared/components/comb";
import { Icon } from "@/shared/components/icon";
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
      <ul className="rows missions">
        {missions.map((mission) => (
          <li key={mission.id}>
            <span className="plus">
              +{mission.points}
              <span className="visually-hidden"> puntos</span>
            </span>{" "}
            <span>
              <strong>{mission.name}</strong>
              <br /> <small>{PERIOD_LABELS[mission.period]}</small>
            </span>{" "}
            {mission.completed ? (
              <span className="badge confirmed">¡Cumplida!</span>
            ) : mission.goal !== null ? (
              <span className="mission-progress">
                <Comb value={mission.progress} max={mission.goal} teeth={mission.goal} />
                Llevas {mission.progress} de {mission.goal}{" "}
                {mission.goal === 1 ? "turno" : "turnos"}.
              </span>
            ) : mission.requested ? (
              <span className="badge pending">El local la está revisando.</span>
            ) : (
              <form action={() => request(mission.id)}>
                <button
                  className="quiet"
                  disabled={pending}
                  aria-label={`Ya la cumplí: ${mission.name}`}
                >
                  <Icon name="check" />
                  Ya la cumplí
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
