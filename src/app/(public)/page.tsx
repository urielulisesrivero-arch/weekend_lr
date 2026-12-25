import Link from "next/link";
import { getProfile } from "@/features/auth/server/session";
import { OpeningHours } from "@/features/schedule/components/opening-hours";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getWhatsapp } from "@/features/settings/server/settings";

export default async function HomePage() {
  const [profile, days, closed, special, whatsapp] = await Promise.all([
    getProfile(),
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
    getWhatsapp(),
  ]);
  return (
    <>
      <div className="hero">
        <h1>Weekend LR</h1>
        <p>Barbería en La Rioja. Reserva tu turno y suma puntos en cada visita.</p>
        {profile ? (
          <>
            <Link className="button" href="/bookings/new">
              Reservar un turno
            </Link>
            <Link className="button" href="/profile">
              Mi perfil
            </Link>
          </>
        ) : (
          <>
            <Link className="button" href="/register">
              Crear cuenta
            </Link>
            <Link className="button" href="/login">
              Iniciar sesión
            </Link>
          </>
        )}
        <div className="pole" aria-hidden />
      </div>
      <div className="columns">
        <OpeningHours days={days} closed={closed} special={special} />
        <section aria-labelledby="place-title">
          <h2 id="place-title">Dónde estamos</h2>
          <p>Oncativo, esquina Paso de la Patria, La Rioja.</p>
          <p>
            Instagram: <a href="https://www.instagram.com/weekend_lr/">weekend_lr</a>
          </p>
          <WhatsappLink number={whatsapp} />
        </section>
      </div>
    </>
  );
}
