import type { Metadata } from "next";
import { ChangesList } from "@/features/admin-changes/components/changes-list";
import { listAdminChanges } from "@/features/admin-changes/server/list-changes";
import { requireAdmin } from "@/features/auth/server/session";
import { Link } from "@/shared/components/link";
import { parsePage } from "@/shared/lib/page";

export const metadata: Metadata = { title: "Cambios de los admins" };

export default async function AdminChangesPage({ searchParams }: PageProps<"/admin/changes">) {
  await requireAdmin();
  const page = parsePage((await searchParams).page);
  const { changes, hasMore } = await listAdminChanges(page);
  return (
    <>
      <h1>Cambios de los admins</h1>
      <p>
        Quién cambió los servicios, los beneficios, las misiones y las cuentas. Nadie puede editar
        ni borrar esta lista. Al eliminar los datos de un cliente, solo queda que se eliminó una
        cuenta. Los cambios del alias y los otros datos de pago están en{" "}
        <Link href="/admin/settings">Pagos y contacto</Link>.
      </p>
      {changes.length > 0 ? (
        <ChangesList changes={changes} />
      ) : (
        <p>{page > 1 ? "No hay cambios en esta página." : "Todavía no hay cambios."}</p>
      )}
      {page > 1 && <Link href={`/admin/changes?page=${page - 1}`}>Anteriores</Link>}{" "}
      {hasMore && <Link href={`/admin/changes?page=${page + 1}`}>Siguientes</Link>}
    </>
  );
}
