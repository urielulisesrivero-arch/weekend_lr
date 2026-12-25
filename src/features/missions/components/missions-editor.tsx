import { setMissionActive } from "../server/actions";
import type { Mission } from "../server/list-missions";
import { MissionForm } from "./mission-form";

export function MissionsEditor({ missions }: { missions: Mission[] }) {
  return (
    <>
      <p>
        <strong>Misiones de turnos:</strong> los puntos se suman solos cuando confirmas el pago del
        turno que completa la misión. Cuentan los turnos reservados desde que empieza la misión,
        según el día del turno. Los turnos con el descuento de cumpleaños no cuentan.
      </p>
      <p>
        <strong>Misiones que apruebas:</strong> el cliente avisa que la cumplió, y suma los puntos
        cuando lo apruebas en esta página.
      </p>
      <p>
        No des puntos por reseñas en Google ni por seguir o etiquetar al local en Instagram. Esas
        empresas lo prohíben y pueden sancionar la cuenta.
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
            <p>
              {mission.goal === null ? "La apruebas tú. " : "De turnos. "}
              {mission.active ? "Activa" : "Desactivada: los clientes no la ven"}
            </p>
            <MissionForm mission={mission} manual={mission.goal === null} />
            <form action={setMissionActive.bind(null, mission.id, !mission.active)}>
              <button
                className="secondary"
                aria-label={`${mission.active ? "Desactivar" : "Activar"} ${mission.name}`}
              >
                {mission.active ? "Desactivar" : "Activar"}
              </button>
            </form>
          </li>
        ))}
      </ul>
      <h2>Agregar una misión de turnos</h2>
      <MissionForm manual={false} />
      <h2>Agregar una misión que apruebas</h2>
      <MissionForm manual />
    </>
  );
}
