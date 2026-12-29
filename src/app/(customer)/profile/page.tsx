import type { Metadata } from "next";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { LogoutEverywhere } from "@/features/auth/components/logout-everywhere";
import { homePath } from "@/features/auth/domain/next-path";
import { requireProfile } from "@/features/auth/server/session";
import { BookingAlertsForm } from "@/features/bookings/components/booking-alerts-form";
import { getBookingAlerts } from "@/features/bookings/server/booking-alerts";
import { NewsForm } from "@/features/news/components/news-form";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { ContactForm } from "@/features/users/components/contact-form";
import { Icon } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function ProfilePage() {
  const profile = await requireProfile();
  return (
    <>
      <h1>Mi perfil</h1>
      {profile.role === "admin" && (
        <p>
          <Link className="button" href={homePath("admin")}>
            Panel de admin
          </Link>
        </p>
      )}
      <ul className="rows identity">
        <li>
          <Icon name="mail" />
          <span>
            <small>Correo</small> {profile.email}
          </span>
        </li>
        <li>
          <Icon name="cake" />
          <span>
            <small>Fecha de nacimiento</small> {formatDate(profile.birth_date)}. Si está mal,
            escríbenos para corregirla.
          </span>
        </li>
      </ul>
      <h2>Tus datos</h2>
      <ContactForm fullName={profile.full_name} phone={profile.phone} />
      {profile.role === "admin" && profile.secondStep && (
        <BookingAlertsForm enabled={await getBookingAlerts(profile.id)} />
      )}
      <NewsForm acceptedAt={profile.news_accepted_at} />
      <p className="with-icon">
        <Icon name="shield" />
        <Link href="/privacy">Privacidad: qué guardamos y cómo pedir que lo eliminemos</Link>
      </p>
      <LogoutButton />
      <LogoutEverywhere />
    </>
  );
}
