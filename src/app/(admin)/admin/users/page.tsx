import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { UsersTable } from "@/features/users/components/users-table";
import { listUsers } from "@/features/users/server/list-users";

export const metadata: Metadata = { title: "Usuarios registrados" };

export default async function AdminUsersPage() {
  const admin = await requireAdmin();
  return (
    <>
      <h1>Usuarios registrados</h1>
      <UsersTable users={await listUsers()} currentUserId={admin.id} />
    </>
  );
}
