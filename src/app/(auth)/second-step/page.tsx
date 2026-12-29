import type { Metadata } from "next";
import { AddAppForm } from "@/features/auth/components/add-app-form";
import { AppCodeForm } from "@/features/auth/components/app-code-form";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { readNextPath } from "@/features/auth/domain/next-path";
import { readApps } from "@/features/auth/server/app-code";
import { confirmSecondStep } from "@/features/auth/server/second-step";
import { requireSecondStep } from "@/features/auth/server/session";
import { createClient } from "@/shared/lib/supabase/server";

export const metadata: Metadata = { title: "Verificación en dos pasos" };

export default async function SecondStepPage({ searchParams }: PageProps<"/second-step">) {
  const next = readNextPath((await searchParams).next);
  await requireSecondStep(next);
  const { ready } = await readApps(await createClient(), next);
  return (
    <>
      <h1>Verificación en dos pasos</h1>
      {ready ? (
        <>
          <p>Abre la aplicación de códigos en tu celular y escribe el que muestra para Weekend.</p>
          <AppCodeForm action={confirmSecondStep.bind(null, next)} submitLabel="Entrar" />
          <p>Si perdiste tu celular, comunícate con quien administra la página.</p>
        </>
      ) : (
        <AddAppForm next={next} />
      )}
      <LogoutButton />
    </>
  );
}
