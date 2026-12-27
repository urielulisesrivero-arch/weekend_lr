import type { Metadata } from "next";
import { RecoveryForm } from "@/features/auth/components/recovery-form";
import { readNextPath, withNext } from "@/features/auth/domain/next-path";
import { skipIfSignedIn } from "@/features/auth/server/session";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Recuperar la contraseña" };

export default async function RecoverPage({ searchParams }: PageProps<"/recover">) {
  const next = readNextPath((await searchParams).next);
  await skipIfSignedIn(next);
  return (
    <>
      <h1>Recuperar la contraseña</h1>
      <RecoveryForm next={next} />
      <p>
        ¿Ya la recordaste? <Link href={withNext("/login", next)}>Iniciar sesión</Link>
      </p>
    </>
  );
}
