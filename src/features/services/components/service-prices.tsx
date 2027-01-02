import { Icon } from "@/shared/components/icon";
import { formatPesos } from "../domain/price";
import type { Service } from "../server/list-services";
import { ServiceIcon } from "./service-icon";

/** The services that customers can book now. */
export function ServicePrices({ services }: { services: Service[] }) {
  const available = services.filter((service) => service.active);
  if (available.length === 0) return null;
  return (
    <section className="tile" aria-labelledby="prices-title">
      <h2 id="prices-title">
        <Icon name="gem" />
        Servicios y precios
      </h2>
      <ul className="services">
        {available.map(({ id, name, price_cents, points }) => (
          <li key={id}>
            <ServiceIcon name={name} />
            <span>
              <strong>{name}</strong>
              {points > 0 && (
                <>
                  <br />
                  <small>
                    <Icon name="points" /> Suma {points} {points === 1 ? "punto" : "puntos"}
                  </small>
                </>
              )}
            </span>
            <strong className="price">${formatPesos(price_cents)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
