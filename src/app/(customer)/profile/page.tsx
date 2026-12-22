import Link from "next/link";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireProfile } from "@/features/auth/server/session";
import { ContactForm } from "@/features/users/components/contact-form";

export default async function ProfilePage() {
  const profile = await requireProfile();
  return (
    <>
      <h1>Mi perfil</h1>
      {profile.role === "admin" && <Link href="/admin/users">Panel de admin</Link>}
      <p>{profile.email}</p>
      <ContactForm fullName={profile.full_name} phone={profile.phone} />
      <LogoutButton />
    </>
  );
}
