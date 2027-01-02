import { Menu, type MenuLink } from "./menu";

const HOME: MenuLink = { href: "/", label: "Inicio", icon: "home" };
const BOOK: MenuLink = { href: "/bookings/new", label: "Reservar", icon: "book" };
const ACCOUNT: MenuLink[] = [
  HOME,
  BOOK,
  { href: "/bookings", label: "Mis turnos", icon: "calendar" },
  { href: "/points", label: "Mis puntos", icon: "points" },
  { href: "/profile", label: "Mi perfil", icon: "user" },
];
const VISITOR: MenuLink[] = [
  HOME,
  BOOK,
  { href: "/login", label: "Iniciar sesión", icon: "login" },
];

/** The menu of the site: in the header of a computer, and at the bottom of a phone. */
export function AccountMenu({ signedIn }: { signedIn: boolean }) {
  return (
    <Menu
      label={signedIn ? "Mi cuenta" : "Weekend"}
      className="tabs account"
      links={signedIn ? ACCOUNT : VISITOR}
    />
  );
}
