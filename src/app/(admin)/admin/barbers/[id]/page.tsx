import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/features/auth/server/session";
import { BarberForm } from "@/features/barbers/components/barber-form";
import { getBarber } from "@/features/barbers/server/list-barbers";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Editar barbero" };

export default async function EditBarberPage({ params }: PageProps<"/admin/barbers/[id]">) {
  await requireAdmin();
  const barber = await getBarber((await params).id);
  if (!barber) notFound();
  return (
    <>
      <h1>Editar barbero</h1>
      <BarberForm barber={barber} />
      <p>
        <Link href="/admin/barbers">Volver a Barberos</Link>
      </p>
    </>
  );
}
