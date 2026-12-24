import Link from "next/link";
import { getProfile } from "@/features/auth/server/session";
import { OpeningHours } from "@/features/schedule/components/opening-hours";
import { listClosedDates, listOpeningDays } from "@/features/schedule/server/schedule";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getWhatsapp } from "@/features/settings/server/settings";

export default async function HomePage() {
  const [profile, days, closed, whatsapp] = await Promise.all([
    getProfile(),
    listOpeningDays(),
    listClosedDates(),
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
      <OpeningHours days={days} closed={closed} />
      <WhatsappLink number={whatsapp} />
    </>
  );
}
