import { LogoutButton } from "@/features/auth/components/logout-button";
import { Menu, type MenuLink } from "@/shared/components/menu";
import { TabMenu } from "@/shared/components/tab-menu";

// Each page checks that the person is an admin, because layouts do not run on every navigation.
export default function AdminLayout({
  children,
  pendingBookings,
  pendingMissions,
}: LayoutProps<"/admin">) {
  const links: (MenuLink & { daily?: boolean })[] = [
    {
      href: "/admin/bookings",
      label: "Turnos",
      icon: "calendar",
      count: pendingBookings,
      daily: true,
    },
    { href: "/admin/services", label: "Servicios", icon: "scissors" },
    { href: "/admin/barbers", label: "Barberos", icon: "razor" },
    { href: "/admin/points", label: "Beneficios", icon: "points" },
    {
      href: "/admin/missions",
      label: "Misiones",
      icon: "target",
      count: pendingMissions,
      daily: true,
    },
    { href: "/admin/codes", label: "Códigos", icon: "ticket", daily: true },
    { href: "/admin/schedule", label: "Días y horarios", icon: "clock" },
    { href: "/admin/users", label: "Usuarios", icon: "users" },
    { href: "/admin/news", label: "Novedades", icon: "megaphone" },
    { href: "/admin/photos", label: "Fotos", icon: "photo" },
    { href: "/admin/statistics", label: "Estadísticas", icon: "chart" },
    { href: "/admin/changes", label: "Cambios", icon: "history" },
    { href: "/admin/settings", label: "Pagos y contacto", icon: "wallet" },
    { href: "/profile", label: "Mi perfil", icon: "user" },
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
