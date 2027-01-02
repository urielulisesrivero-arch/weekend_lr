import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { BookingsReview } from "@/features/bookings/components/bookings-review";
import { parseView, REVIEW_VIEWS } from "@/features/bookings/domain/review";
import {
  countBookingsOn,
  countPendingBookings,
  listBookingsToReview,
} from "@/features/bookings/server/list-bookings-to-review";
import { countMissionRequests } from "@/features/missions/server/list-missions";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { formatPesos } from "@/features/services/domain/price";
import { presetPeriods } from "@/features/statistics/domain/period";
import { getStatistics } from "@/features/statistics/server/get-statistics";
import { Link } from "@/shared/components/link";
import { OnceNotice } from "@/shared/components/once-notice";
import { Summary } from "@/shared/components/summary";
import { parsePage } from "@/shared/lib/page";

export const metadata: Metadata = { title: "Turnos" };

/** Without a number of the summary, the admin can still answer the bookings. */
function skipNumber(error: unknown) {
  console.error(error);
  return null;
}

export default async function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  await requireAdmin();
  const params = await searchParams;
  const view = parseView(params.view);
  const page = parsePage(params.page);
  const today = shopToday();
  const [thisMonth] = presetPeriods(today);
  const [{ bookings, hasMore }, pending, expected, missions, sales] = await Promise.all([
    listBookingsToReview(view, page, today),
    countPendingBookings(),
    countBookingsOn(today).catch(skipNumber),
    countMissionRequests(),
    getStatistics(thisMonth).catch(skipNumber),
  ]);
  return (
    <>
      <h1>Turnos</h1>
      <Summary
        label="Resumen"
        items={[
          {
            href: "/admin/bookings?view=pending",
            icon: "calendar",
            value: pending,
            text: pending === 1 ? "turno por responder" : "turnos por responder",
            urgent: pending > 0,
          },
          expected !== null && {
            href: "/admin/bookings?view=upcoming",
            icon: "users",
            value: expected,
            text: expected === 1 ? "turno para hoy" : "turnos para hoy",
          },
          {
            href: "/admin/missions",
            icon: "target",
            value: missions,
            text: missions === 1 ? "misión por aprobar" : "misiones por aprobar",
            urgent: missions > 0,
          },
          sales && {
            href: "/admin/statistics",
            icon: "chart",
            value: `$${formatPesos(sales.total_cents)}`,
            text: "vendido este mes",
          },
        ]}
      />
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
