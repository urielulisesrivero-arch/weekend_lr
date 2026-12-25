import Link from "next/link";
import { getProfile } from "@/features/auth/server/session";
import { OpeningHours } from "@/features/schedule/components/opening-hours";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";
import { ShopLocation } from "@/features/settings/components/shop-location";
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
      <h1>Weekend LR</h1>
      {profile ? (
        <>
          <Link href="/bookings/new">Reservar un turno</Link> <Link href="/profile">Mi perfil</Link>
        </>
      ) : (
        <>
          <Link href="/login">Iniciar sesión</Link> <Link href="/register">Crear cuenta</Link>
        </>
      )}
      <OpeningHours days={days} closed={closed} special={special} />
      <ShopLocation />
      <WhatsappLink number={whatsapp} />
    </>
  );
}
