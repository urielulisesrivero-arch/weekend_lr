import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { BookingsReview } from "@/features/bookings/components/bookings-review";
import { parseView, REVIEW_VIEWS } from "@/features/bookings/domain/review";
import { listBookingsToReview } from "@/features/bookings/server/list-bookings-to-review";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { Link } from "@/shared/components/link";
import { OnceNotice } from "@/shared/components/once-notice";
import { parsePage } from "@/shared/lib/page";

export const metadata: Metadata = { title: "Turnos" };

export default async function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  await requireAdmin();
  const params = await searchParams;
  const view = parseView(params.view);
  const page = parsePage(params.page);
  const today = shopToday();
  const { bookings, hasMore } = await listBookingsToReview(view, page, today);
  return (
    <>
      <h1>Turnos</h1>
      <nav aria-label="Qué turnos ver">
        {REVIEW_VIEWS.map((item) => (
          <span key={item.id}>
            <Link
              href={`/admin/bookings?view=${item.id}`}
              aria-current={item.id === view ? "page" : undefined}
            >
              {item.label}
            </Link>{" "}
          </span>
        ))}
      </nav>
      <OnceNotice name="moved">
        Pasamos el turno a otro día y quedó confirmado. Le avisamos por correo.
      </OnceNotice>
      <OnceNotice name="moved_unsent">
        Pasamos el turno a otro día y quedó confirmado. No pudimos comprobar que le llegó el correo:
        avísale por WhatsApp.
      </OnceNotice>
      {/* The key drops the last message when the admin opens another list. */}
      <BookingsReview key={`${view}-${page}`} bookings={bookings} today={today} />
      {page > 1 && (
        <Link href={`/admin/bookings?view=${view}&page=${page - 1}`}>Anteriores</Link>
      )}{" "}
      {hasMore && <Link href={`/admin/bookings?view=${view}&page=${page + 1}`}>Siguientes</Link>}
    </>
  );
}
