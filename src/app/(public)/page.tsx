import type { Metadata } from "next";
import Image from "next/image";
import { getProfile } from "@/features/auth/server/session";
import { OpeningHours } from "@/features/schedule/components/opening-hours";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";
import { Haircuts } from "@/features/services/components/haircuts";
import { ServicePrices } from "@/features/services/components/service-prices";
import { listServices } from "@/features/services/server/list-services";
import { ShopLocation } from "@/features/settings/components/shop-location";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getWhatsapp } from "@/features/settings/server/settings";
import { Link } from "@/shared/components/link";
import { Logo } from "@/shared/components/logo";
import shop from "./shop.jpg";

export const metadata: Metadata = { robots: { index: true } };

export default async function HomePage() {
  const [profile, days, closed, special, services, whatsapp] = await Promise.all([
    getProfile(),
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
    listServices(),
    getWhatsapp(),
  ]);
  return (
    <>
      <div className="hero">
        <div className="hero-text">
          <h1>
            <Logo />
          </h1>
          <p>Barbería en La Rioja. Reserva tu turno y suma puntos en cada visita.</p>
          {/* Without a session, it asks to sign in or register, and then opens the booking. */}
          <Link className="button" href="/bookings/new">
            Reservar un turno
          </Link>
          {profile ? (
            <Link className="button" href="/profile">
              Mi perfil
            </Link>
          ) : (
            <>
              <Link className="button" href="/login">
                Iniciar sesión
              </Link>
              <Link className="button" href="/register">
                Crear cuenta
              </Link>
            </>
          )}
        </div>
        <Image
          src={shop}
          alt="El local por dentro, con los sillones de la barbería y los percheros de ropa"
          sizes="(max-width: 60rem) 100vw, 50vw"
          preload
        />
      </div>
      <ServicePrices services={services} />
      <Haircuts />
      <div className="columns">
        <OpeningHours days={days} closed={closed} special={special} />
        <div>
          <ShopLocation />
          <p>
            Instagram: <a href="https://www.instagram.com/weekend_lr/">weekend_lr</a>
          </p>
          <WhatsappLink number={whatsapp} />
        </div>
      </div>
    </>
  );
}
