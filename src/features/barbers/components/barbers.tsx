import type { Barber } from "../domain/barber";
import { Icon } from "@/shared/components/icon";
import { BarberCard } from "./barber-card";

/** Presents who works at the shop. Without anyone, there is nothing to show. */
export function Barbers({ barbers, thisYear }: { barbers: Barber[]; thisYear: number }) {
  // An admin also gets the hidden ones.
  const visible = barbers.filter((barber) => barber.visible);
  if (visible.length === 0) return null;
  return (
    <section className="tile" aria-labelledby="barbers-title">
      <h2 id="barbers-title">
        <Icon name="users" />
        Nuestros barberos
      </h2>
      <p>Al reservar elegís el día. Te atiende el barbero que esté libre.</p>
      <ul className="barbers">
        {visible.map((barber) => (
          <li key={barber.id}>
            <BarberCard barber={barber} thisYear={thisYear} heading="h3" />
          </li>
        ))}
      </ul>
    </section>
  );
}
