import type { Metadata } from "next";
import { requireProfile } from "@/features/auth/server/session";
import { listBirthdayDates } from "@/features/birthday-discount/server/birthday-dates";
import { BookingForm } from "@/features/bookings/components/booking-form";
import { MAX_PENDING } from "@/features/bookings/domain/booking";
import { countPendingBookings, hasUnpaidBooking } from "@/features/bookings/server/list-bookings";
import { getMyBalance } from "@/features/payments/server/balance";
import { listRedemptions } from "@/features/points/server/points";
import { listCalendarDays, listOpenDates } from "@/features/schedule/domain/open-dates";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";
import { listServices } from "@/features/services/server/list-services";
import { getSettings } from "@/features/settings/server/settings";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Reservar un turno" };

export default async function NewBookingPage() {
  const profile = await requireProfile();
  // Said before the customer transfers. The database checks it again.
  if ((await countPendingBookings(profile.id)) >= MAX_PENDING) {
    return (
      <>
        <h1>Reservar un turno</h1>
        <p className="card">
          Ya tienes {MAX_PENDING} turnos pendientes, que es el máximo. Podrás reservar otro cuando
          confirmemos alguno, o si cancelas uno en <Link href="/bookings">Mis turnos</Link>. Si
          necesitas más, escríbenos.
        </p>
      </>
    );
  }
  const [
    services,
    days,
    closed,
    special,
    settings,
    redemptions,
    birthdayDates,
    balance,
    hasUnpaid,
  ] = await Promise.all([
    listServices(),
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
    getSettings(),
    listRedemptions(profile.id),
    listBirthdayDates(),
    getMyBalance(),
    hasUnpaidBooking(profile.id),
  ]);
  return (
    <>
      <h1>Reservar un turno</h1>
      <BookingForm
        customerId={profile.id}
        balance={balance}
        hasUnpaid={hasUnpaid}
        birthdayDates={birthdayDates}
        services={services.filter((service) => service.active)}
        codes={redemptions.filter((item) => item.status === "active")}
        days={listCalendarDays()}
        dates={listOpenDates(
          days,
          closed.map((item) => item.closed_on),
          special,
        )}
        settings={settings}
      />
    </>
  );
}
