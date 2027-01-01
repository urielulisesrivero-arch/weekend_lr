import type { Metadata } from "next";
import Image from "next/image";
import { getProfile } from "@/features/auth/server/session";
import { Barbers } from "@/features/barbers/components/barbers";
import { listBarbers } from "@/features/barbers/server/list-barbers";
import { ChangingPhotos } from "@/features/home-photos/components/changing-photos";
import { listHomePhotos } from "@/features/home-photos/server/list-home-photos";
import { OpeningHours } from "@/features/schedule/components/opening-hours";
import { shopToday } from "@/features/schedule/domain/closed-date";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";
import { Haircuts } from "@/features/services/components/haircuts";
import { ServicePrices } from "@/features/services/components/service-prices";
import { listServices } from "@/features/services/server/list-services";
import { ShopLocation } from "@/features/settings/components/shop-location";
import { Icon } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";
import { Logo } from "@/shared/components/logo";
import { RiseOnScroll } from "@/shared/components/rise-on-scroll";
import shop from "./shop.jpg";

export const metadata: Metadata = { robots: { index: true } };

export default async function HomePage() {
  const [profile, days, closed, special, services, photos, barbers] = await Promise.all([
    getProfile(),
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
    listServices(),
    listHomePhotos(),
    listBarbers(),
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
            <Icon name="book" />
            Reservar un turno
          </Link>
          {profile ? (
            <Link className="button" href="/profile">
              <Icon name="user" />
              Mi perfil
            </Link>
          ) : (
            <>
              <Link className="button" href="/login">
                <Icon name="login" />
                Iniciar sesión
              </Link>
              <p className="hero-register">
                ¿Primera vez? <Link href="/register">Crear cuenta</Link>
              </p>
            </>
          )}
        </div>
        <ChangingPhotos photos={photos}>
          <Image
            src={shop}
            alt="El local por dentro, con los sillones de la barbería y los percheros de ropa"
            sizes="(max-width: 60rem) 100vw, 50vw"
            preload
          />
        </ChangingPhotos>
      </div>
      <RiseOnScroll>
        <ServicePrices services={services} />
        <Haircuts />
        <Barbers barbers={barbers} thisYear={Number(shopToday().slice(0, 4))} />
        <div className="columns">
          <OpeningHours days={days} closed={closed} special={special} />
          <div>
            <ShopLocation />
            <p>
              <a
                className="instagram"
                href="https://www.instagram.com/weekend_lr/"
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="instagram" />
                <span>
                  <strong>@weekend_lr</strong>
                  <small>Mira nuestro trabajo en Instagram</small>
                </span>
              </a>
            </p>
          </div>
        </div>
      </RiseOnScroll>
    </>
  );
}
