import { setMissionActive } from "../server/actions";
import type { Mission } from "../server/list-missions";
import { MissionForm } from "./mission-form";

export function MissionsEditor({ missions }: { missions: Mission[] }) {
  return (
    <>
      <p>
        Los puntos se suman solos cuando confirmas el pago del turno que completa la misión. Cuentan
        los turnos reservados desde que agregas la misión, según el día del turno. Los turnos con el
        descuento de cumpleaños no cuentan.
      </p>
      <p>
        Si cambias una misión, los puntos que ya dio quedan igual. Si cambias cada cuánto se puede
        cumplir, vuelve a empezar para todos.
      </p>
      {missions.length === 0 && <p>Todavía no hay misiones.</p>}
      <ul>
        {missions.map((mission) => (
          <li key={mission.id}>
            <h2>{mission.name}</h2>
            <p>{mission.active ? "Activa" : "Desactivada: los clientes no la ven"}</p>
            <MissionForm mission={mission} />
            <form action={setMissionActive.bind(null, mission.id, !mission.active)}>
              <button aria-label={`${mission.active ? "Desactivar" : "Activar"} ${mission.name}`}>
                {mission.active ? "Desactivar" : "Activar"}
              </button>
            </form>
          </li>
        ))}
      </ul>
      <h2>Agregar una misión</h2>
      <MissionForm />
    </>
  );
}
