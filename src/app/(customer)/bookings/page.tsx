import type { Metadata } from "next";
import { requireProfile } from "@/features/auth/server/session";
import { BookingList } from "@/features/bookings/components/booking-list";
import { listCustomerBookings } from "@/features/bookings/server/list-bookings";
import { describeMyBalance } from "@/features/payments/domain/balance";
import { getMyBalance } from "@/features/payments/server/balance";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getWhatsapp } from "@/features/settings/server/settings";

export const metadata: Metadata = { title: "Mis turnos" };

export default async function BookingsPage() {
  const profile = await requireProfile();
  const [bookings, balance, whatsapp] = await Promise.all([
    listCustomerBookings(profile.id),
    getMyBalance(),
    getWhatsapp(),
  ]);
  return (
    <>
      <h1>Mis turnos</h1>
      {balance !== 0 && (
        <p className="card">
          <strong>{describeMyBalance(balance)}</strong>
        </p>
      )}
      <BookingList bookings={bookings} today={shopToday()} />
      <WhatsappLink number={whatsapp} />
    </>
  );
}
