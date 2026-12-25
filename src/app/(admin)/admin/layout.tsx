import type { ReactNode } from "react";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { Menu } from "@/shared/components/menu";

const LINKS = [
  { href: "/admin/bookings", label: "Turnos" },
  { href: "/admin/services", label: "Servicios" },
  { href: "/admin/points", label: "Beneficios" },
  { href: "/admin/missions", label: "Misiones" },
  { href: "/admin/codes", label: "Códigos" },
  { href: "/admin/schedule", label: "Días y horarios" },
  { href: "/admin/users", label: "Usuarios" },
  { href: "/admin/news", label: "Novedades" },
  { href: "/admin/statistics", label: "Estadísticas" },
  { href: "/admin/settings", label: "Pagos y contacto" },
  { href: "/profile", label: "Mi perfil" },
];

// Each page checks that the person is an admin, because layouts do not run on every navigation.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="panel">
      <Menu label="Panel de admin" links={LINKS} />
      <div>
        {children}
        <LogoutButton />
      </div>
    </div>
  );
}
