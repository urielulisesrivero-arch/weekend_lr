import { setServiceActive } from "../server/actions";
import type { Service } from "../server/list-services";
import { ServiceForm } from "./service-form";

export function ServicesEditor({ services }: { services: Service[] }) {
  return (
    <>
      <p>Los cambios de precio y puntos valen para los turnos nuevos, no para los ya reservados.</p>
      <ul>
        {services.map((service) => (
          <li key={service.id}>
            <h2>{service.name}</h2>
            <p>{service.active ? "Disponible" : "No disponible"}</p>
            <ServiceForm service={service} />
            <form action={setServiceActive.bind(null, service.id, !service.active)}>
              <button
                className="secondary"
                aria-label={`${service.active ? "Desactivar" : "Activar"} ${service.name}`}
              >
                {service.active ? "Desactivar" : "Activar"}
              </button>
            </form>
          </li>
        ))}
      </ul>
      <h2>Agregar un servicio</h2>
      <ServiceForm />
    </>
  );
}
