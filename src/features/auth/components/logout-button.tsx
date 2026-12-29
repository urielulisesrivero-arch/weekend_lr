import { Icon } from "@/shared/components/icon";
import { logout } from "../server/actions";

export function LogoutButton() {
  return (
    <form action={logout}>
      <button className="quiet">
        <Icon name="logout" />
        Cerrar sesión
      </button>
    </form>
  );
}
