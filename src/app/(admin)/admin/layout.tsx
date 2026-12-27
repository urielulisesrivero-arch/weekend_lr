import { LogoutButton } from "@/features/auth/components/logout-button";
import { Menu } from "@/shared/components/menu";
import { TabMenu } from "@/shared/components/tab-menu";

// Each page checks that the person is an admin, because layouts do not run on every navigation.
export default function AdminLayout({
  children,
  pendingBookings,
  pendingMissions,
}: LayoutProps<"/admin">) {
  const links = [
    { href: "/admin/bookings", label: "Turnos", count: pendingBookings, daily: true },
    { href: "/admin/services", label: "Servicios" },
    { href: "/admin/points", label: "Beneficios" },
    { href: "/admin/missions", label: "Misiones", count: pendingMissions, daily: true },
    { href: "/admin/codes", label: "Códigos", daily: true },
    { href: "/admin/schedule", label: "Días y horarios" },
    { href: "/admin/users", label: "Usuarios" },
    { href: "/admin/news", label: "Novedades" },
    { href: "/admin/statistics", label: "Estadísticas" },
    { href: "/admin/settings", label: "Pagos y contacto" },
    { href: "/profile", label: "Mi perfil" },
  ];
  return (
    <div className="panel">
      {/* The styles show one of them, depending on the width of the screen. */}
      <Menu label="Panel de admin" links={links} />
      <TabMenu label="Panel de admin" links={links} />
      <div>
        {children}
        <LogoutButton />
      </div>
    </div>
  );
}
