import Link from "next/link";
import { requireProfile } from "@/features/auth/server/session";
import { BookingList } from "@/features/bookings/components/booking-list";
import { listCustomerBookings } from "@/features/bookings/server/list-bookings";
import { describeMyBalance } from "@/features/payments/domain/balance";
import { getMyBalance } from "@/features/payments/server/balance";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getWhatsapp } from "@/features/settings/server/settings";

export default async function BookingsPage({ searchParams }: PageProps<"/bookings">) {
  const profile = await requireProfile();
  const { reserved } = await searchParams;
  const [bookings, balance, whatsapp] = await Promise.all([
    listCustomerBookings(profile.id),
    getMyBalance(),
    getWhatsapp(),
  ]);
  return (
    <>
      <h1>Mis turnos</h1>
      {reserved && (
        <p role="status">Reservamos tu turno. Queda pendiente hasta que lo confirmemos.</p>
      )}
      {balance !== 0 && (
        <p>
          <strong>{describeMyBalance(balance)}</strong>
        </p>
      )}
      <BookingList bookings={bookings} today={shopToday()} />
      <WhatsappLink number={whatsapp} />
      <Link href="/bookings/new">Reservar un turno</Link> <Link href="/profile">Mi perfil</Link>
    </>
  );
}
