import { logout } from "../server/actions";

export function LogoutButton() {
  return (
    <form action={logout}>
      <button className="secondary">Cerrar sesión</button>
    </form>
  );
}
