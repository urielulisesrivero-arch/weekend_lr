import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/components/login-form";
import { readNextPath, withNext } from "@/features/auth/domain/next-path";
import { skipIfSignedIn } from "@/features/auth/server/session";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { reason, next: wanted } = await searchParams;
  const next = readNextPath(wanted);
  const { deactivated } = await skipIfSignedIn(next);
  return (
    <>
      <h1>Iniciar sesión</h1>
      {(deactivated || reason === "deactivated") && (
        <p role="alert">Tu cuenta está dada de baja. Comunícate con la barbería.</p>
      )}
      {reason === "closed" && (
        <p role="status">
          Cerramos tu sesión en todos los dispositivos. En los otros puede tardar hasta una hora.
        </p>
      )}
      {reason === "not-closed" && (
        <p role="alert">
          Tu sesión en este dispositivo ya estaba cerrada. Vuelve a entrar para cerrarla en todos.
        </p>
      )}
      <LoginForm next={next} />
      <p>
        <Link href={withNext("/recover", next)}>Olvidé mi contraseña</Link>
      </p>
      <p className="switch">
        ¿No tienes cuenta? <Link href={withNext("/register", next)}>Crear cuenta</Link>
      </p>
    </>
  );
}
