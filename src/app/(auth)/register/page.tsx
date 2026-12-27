import type { Metadata } from "next";
import { RegisterForm } from "@/features/auth/components/register-form";
import { readNextPath, withNext } from "@/features/auth/domain/next-path";
import { skipIfSignedIn } from "@/features/auth/server/session";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function RegisterPage({ searchParams }: PageProps<"/register">) {
  const next = readNextPath((await searchParams).next);
  await skipIfSignedIn(next);
  return (
    <>
      <h1>Crear cuenta</h1>
      <p>
        Guardamos estos datos para tus turnos, tus puntos y el descuento de cumpleaños. Lee en{" "}
        <Link href="/privacy">Privacidad</Link> quién los ve y cómo pedir que los eliminemos.
      </p>
      <RegisterForm next={next} />
      <p>
        ¿Ya tienes cuenta? <Link href={withNext("/login", next)}>Iniciar sesión</Link>
      </p>
    </>
  );
}
