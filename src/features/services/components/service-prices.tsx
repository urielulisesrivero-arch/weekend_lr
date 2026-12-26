import { formatPesos } from "../domain/price";
import type { Service } from "../server/list-services";

/** The services that customers can book now. */
export function ServicePrices({ services }: { services: Service[] }) {
  const available = services.filter((service) => service.active);
  if (available.length === 0) return null;
  return (
    <section aria-labelledby="prices-title">
      <h2 id="prices-title">Servicios y precios</h2>
      <ul className="rows">
        {available.map(({ id, name, price_cents, points }) => (
          <li key={id}>
            <span>
              <strong>{name}</strong>
              {points > 0 && (
                <>
                  <br />
                  Suma {points} {points === 1 ? "punto" : "puntos"}
                </>
              )}
            </span>
            <strong>${formatPesos(price_cents)}</strong>
          </li>
        ))}
      </ul>
    </section>
  );
}
