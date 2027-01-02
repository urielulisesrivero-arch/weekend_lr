import { LogoutButton } from "@/features/auth/components/logout-button";
import { GroupedMenu, type MenuGroup, type MenuLink } from "@/shared/components/menu";
import { TabMenu } from "@/shared/components/tab-menu";

const GROUPS: MenuGroup[] = [
  {
    title: "El local",
    links: [
      { href: "/admin/services", label: "Servicios", icon: "scissors" },
      { href: "/admin/barbers", label: "Barberos", icon: "pole" },
      { href: "/admin/schedule", label: "Días y horarios", icon: "clock" },
      { href: "/admin/photos", label: "Fotos", icon: "photo" },
      { href: "/admin/settings", label: "Pagos y contacto", icon: "wallet" },
    ],
  },
  {
    title: "Clientes",
    links: [
      { href: "/admin/users", label: "Usuarios", icon: "users" },
      { href: "/admin/points", label: "Beneficios", icon: "points" },
      { href: "/admin/news", label: "Novedades", icon: "megaphone" },
    ],
  },
  {
    title: "Control y cuenta",
    links: [
      { href: "/admin/statistics", label: "Estadísticas", icon: "chart" },
      { href: "/admin/changes", label: "Cambios", icon: "history" },
      { href: "/profile", label: "Mi perfil", icon: "user" },
    ],
  },
];

// Each page checks that the person is an admin, because layouts do not run on every navigation.
export default function AdminLayout({
  children,
  bar,
  pendingBookings,
  pendingMissions,
}: LayoutProps<"/admin">) {
  const daily: MenuLink[] = [
    { href: "/admin/bookings", label: "Turnos", icon: "calendar", count: pendingBookings },
    { href: "/admin/missions", label: "Misiones", icon: "target", count: pendingMissions },
    { href: "/admin/codes", label: "Códigos", icon: "ticket" },
  ];
  return (
    <>
      {bar}
      <div className="panel">
        {/* The styles show one of them, depending on the width of the screen. */}
        <GroupedMenu
          label="Panel de admin"
          groups={[{ title: "Día a día", links: daily }, ...GROUPS]}
        />
        <TabMenu label="Panel de admin" daily={daily} groups={GROUPS} />
        <div>
          {children}
          <LogoutButton />
        </div>
      </div>
    </>
  );
}
