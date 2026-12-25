import Link from "next/link";
import type { ReactNode } from "react";
import { LogoutButton } from "@/features/auth/components/logout-button";

// Each page checks that the person is an admin, because layouts do not run on every navigation.
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <nav aria-label="Panel de admin">
        <Link href="/admin/bookings">Turnos</Link> <Link href="/admin/services">Servicios</Link>{" "}
        <Link href="/admin/points">Beneficios</Link> <Link href="/admin/missions">Misiones</Link>{" "}
        <Link href="/admin/codes">Códigos</Link> <Link href="/admin/schedule">Días y horarios</Link>{" "}
        <Link href="/admin/users">Usuarios</Link> <Link href="/admin/news">Novedades</Link>{" "}
        <Link href="/admin/statistics">Estadísticas</Link>{" "}
        <Link href="/admin/settings">Pagos y contacto</Link> <Link href="/profile">Mi perfil</Link>
      </nav>
      {children}
      <LogoutButton />
    </>
  );
}
