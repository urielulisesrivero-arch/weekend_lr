import { LogoutButton } from "@/features/auth/components/logout-button";
import { requireAdmin } from "@/features/auth/server/session";
import { UsersTable } from "@/features/users/components/users-table";
import { listUsers } from "@/features/users/server/list-users";

export default async function AdminUsersPage() {
  const admin = await requireAdmin();
  return (
    <>
      <h1>Usuarios registrados</h1>
      <UsersTable users={await listUsers()} currentUserId={admin.id} />
      <LogoutButton />
    </>
  );
}
