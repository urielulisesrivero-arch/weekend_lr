import Link from "next/link";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireProfile } from "@/features/auth/server/session";
import { PaymentDetails } from "@/features/settings/components/payment-details";
import { WhatsappLink } from "@/features/settings/components/whatsapp-link";
import { getSettings } from "@/features/settings/server/settings";
import { ContactForm } from "@/features/users/components/contact-form";

export default async function ProfilePage() {
  const profile = await requireProfile();
  const settings = await getSettings();
  return (
    <>
      <h1>Mi perfil</h1>
      {profile.role === "admin" && <Link href="/admin/users">Panel de admin</Link>}
      <p>{profile.email}</p>
      <ContactForm fullName={profile.full_name} phone={profile.phone} />
      <PaymentDetails settings={settings} />
      <WhatsappLink number={settings.whatsapp} />
      <LogoutButton />
    </>
  );
}
