import Link from "next/link";
import { requireProfile } from "@/features/auth/server/session";
import { listUsedBirthdayYears } from "@/features/birthday-discount/server/used-years";
import { BookingForm } from "@/features/bookings/components/booking-form";
import { listRedemptions } from "@/features/points/server/points";
import { listOpenDates } from "@/features/schedule/domain/open-dates";
import {
  listClosedDates,
  listOpeningDays,
  listSpecialDates,
} from "@/features/schedule/server/schedule";
import { listServices } from "@/features/services/server/list-services";
import { PaymentDetails } from "@/features/settings/components/payment-details";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getSettings } from "@/features/settings/server/settings";

export default async function NewBookingPage() {
  const profile = await requireProfile();
  const [services, days, closed, special, settings, redemptions, usedBirthdayYears] =
    await Promise.all([
      listServices(),
      listOpeningDays(),
      listClosedDates(),
      listSpecialDates(),
      getSettings(),
      listRedemptions(profile.id),
      listUsedBirthdayYears(profile.id),
    ]);
  return (
    <>
      <h1>Reservar un turno</h1>
      <BookingForm
        customerId={profile.id}
        birthDate={profile.birth_date}
        usedBirthdayYears={usedBirthdayYears}
        services={services.filter((service) => service.active)}
        codes={redemptions.filter((item) => item.status === "active")}
        dates={listOpenDates(
          days,
          closed.map((item) => item.closed_on),
          special,
        )}
      >
        <PaymentDetails settings={settings} />
      </BookingForm>
      <WhatsappLink number={settings.whatsapp} />
      <Link href="/bookings">Mis turnos</Link>
    </>
  );
}
