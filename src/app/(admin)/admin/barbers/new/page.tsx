import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { BarberForm } from "@/features/barbers/components/barber-form";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Agregar un barbero" };

export default async function NewBarberPage() {
  await requireAdmin();
  return (
    <>
      <h1>Agregar un barbero</h1>
      <BarberForm />
      <p>
        <Link href="/admin/barbers">Volver a Barberos</Link>
      </p>
    </>
  );
}
