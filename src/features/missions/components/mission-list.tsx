import { PERIOD_LABELS } from "../domain/mission";
import type { MyMission } from "../server/list-missions";

export function MissionList({ missions }: { missions: MyMission[] }) {
  return (
    <ul>
      {missions.map((mission) => (
        <li key={mission.id}>
          <strong>{mission.name}</strong>: {mission.points} puntos. {PERIOD_LABELS[mission.period]}.{" "}
          {mission.completed
            ? "¡Cumplida!"
            : `Llevas ${mission.progress} de ${mission.goal} ${mission.goal === 1 ? "turno" : "turnos"}.`}
        </li>
      ))}
    </ul>
  );
}
