import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { UserSearch } from "@/features/users/components/user-search";
import { UsersTable } from "@/features/users/components/users-table";
import { parseSearch, searchWords } from "@/features/users/domain/search";
import { listUsers } from "@/features/users/server/list-users";
import { Link } from "@/shared/components/link";
import { OnceNotice } from "@/shared/components/once-notice";
import { parsePage } from "@/shared/lib/page";

export const metadata: Metadata = { title: "Usuarios registrados" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const search = parseSearch(params.search);
  const page = parsePage(params.page);
  const { users, hasMore } = await listUsers(searchWords(search), page);
  const pageLink = (number: number) => ({
    pathname: "/admin/users",
    query: { ...(search && { search }), page: number },
  });
  return (
    <>
      <h1>Usuarios registrados</h1>
      <OnceNotice name="erased">Eliminamos los datos del cliente.</OnceNotice>
      <UserSearch search={search} />
      {/* The key drops the last message when the admin opens another list. */}
      <UsersTable
        key={`${page}-${search}`}
        users={users}
        currentUserId={admin.id}
        empty={
          search ? "No encontramos usuarios con esa búsqueda." : "No hay usuarios en esta página."
        }
      />
      {page > 1 && <Link href={pageLink(page - 1)}>Anteriores</Link>}{" "}
      {hasMore && <Link href={pageLink(page + 1)}>Siguientes</Link>}
    </>
  );
}
