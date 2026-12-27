import type { Metadata } from "next";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { homePath } from "@/features/auth/domain/next-path";
import { requireProfile } from "@/features/auth/server/session";
import { NewsForm } from "@/features/news/components/news-form";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getWhatsapp } from "@/features/settings/server/settings";
import { ContactForm } from "@/features/users/components/contact-form";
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
      <p>{profile.email}</p>
      <p>
        Fecha de nacimiento: {formatDate(profile.birth_date)}. Si está mal, escríbenos para
        corregirla.
      </p>
      <ContactForm fullName={profile.full_name} phone={profile.phone} />
      <NewsForm acceptedAt={profile.news_accepted_at} />
      <WhatsappLink number={await getWhatsapp()} />
      <p>
        <Link href="/privacy">Privacidad: qué guardamos y cómo pedir que lo eliminemos</Link>
      </p>
      <LogoutButton />
    </>
  );
}
