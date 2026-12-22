import Link from "next/link";
import { getProfile } from "@/features/auth/server/session";

export default async function HomePage() {
  const profile = await getProfile();
  return (
    <>
      <h1>Weekend LR</h1>
      {profile ? (
        <Link href="/profile">Mi perfil</Link>
      ) : (
        <>
          <Link href="/login">Iniciar sesión</Link> <Link href="/register">Crear cuenta</Link>
        </>
      )}
    </>
  );
}
