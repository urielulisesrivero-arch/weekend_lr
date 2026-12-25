import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { reason } = await searchParams;
  return (
    <>
      <h1>Iniciar sesión</h1>
      {reason === "deactivated" && (
        <p role="alert">Tu cuenta está dada de baja. Comunícate con la barbería.</p>
      )}
      <LoginForm />
      <p>
        ¿No tienes cuenta? <Link href="/register">Crear cuenta</Link>
      </p>
    </>
  );
}
