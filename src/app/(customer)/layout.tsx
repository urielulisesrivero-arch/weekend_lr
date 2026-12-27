import type { ReactNode } from "react";
import { WhatsappButton } from "@/features/settings/components/whatsapp-button";
import { Menu } from "@/shared/components/menu";

const LINKS = [
  { href: "/bookings/new", label: "Reservar un turno" },
  { href: "/bookings", label: "Mis turnos" },
  { href: "/points", label: "Mis puntos" },
  { href: "/profile", label: "Mi perfil" },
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
