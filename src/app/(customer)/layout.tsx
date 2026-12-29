import type { ReactNode } from "react";
import { WhatsappButton } from "@/features/settings/components/whatsapp-button";
import { Menu, type MenuLink } from "@/shared/components/menu";

const LINKS: MenuLink[] = [
  { href: "/bookings/new", label: "Reservar", icon: "book" },
  { href: "/bookings", label: "Mis turnos", icon: "calendar" },
  { href: "/points", label: "Mis puntos", icon: "points" },
  { href: "/profile", label: "Mi perfil", icon: "user" },
];

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Menu label="Mi cuenta" className="tabs" links={LINKS} />
      {children}
      <WhatsappButton />
    </>
  );
}
