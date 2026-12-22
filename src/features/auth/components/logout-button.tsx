import { logout } from "../server/actions";

export function LogoutButton() {
  return (
    <form action={logout}>
      <button>Cerrar sesión</button>
    </form>
  );
}
