import { createClient } from "@/shared/lib/supabase/server";
import { listBalances } from "@/features/payments/server/balance";
import type { ReviewView } from "../domain/review";
import { withPayment, type BookingRow, type CustomerBooking } from "./list-bookings";

export type BookingToReview = CustomerBooking & {
  points: number;
  /** Null when their data was deleted. */
  customer: { id: string; full_name: string; phone: string; birth_date: string } | null;
  /** The balance of the customer today, in cents. Below zero, they owe money. */
  balance: number;
};

const PAGE_SIZE = 50;

/** How many bookings wait for an answer. Zero if it fails, because the menu works without it. */
export async function countPendingBookings() {
  const supabase = await createClient();
  const { count } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return count ?? 0;
}

/**
 * One page of bookings. Row-level security returns every booking only to admins.
 * Confirmed bookings move to the history the day after.
 */
export async function listBookingsToReview(view: ReviewView, page: number, today: string) {
  const supabase = await createClient();
  const table = supabase.from("bookings").select(
    `id, booking_date, price_cents, points, status, birthday_year, paid_with_balance, rejection_reason, services(name), point_movements(kind),
       customer:profiles!bookings_customer_id_fkey(id, full_name, phone, birth_date)`,
  );
  const filtered = {
    pending: () => table.eq("status", "pending"),
    upcoming: () => table.eq("status", "confirmed").gte("booking_date", today),
    history: () =>
      table.or(
        `status.in.(rejected,cancelled,no_show),and(status.eq.confirmed,booking_date.lt.${today})`,
      ),
  }[view]();
  const first = (page - 1) * PAGE_SIZE;
  const ascending = view !== "history";
  const { data, error } = await filtered
    .order("booking_date", { ascending })
    .order("created_at", { ascending })
    .order("id")
    // One more than the page, to know whether there is another one.
    .range(first, first + PAGE_SIZE)
    .overrideTypes<Omit<BookingRow<BookingToReview>, "balance">[], { merge: false }>();
  if (error) throw new Error("Could not load the bookings", { cause: error });
  const rows = data.slice(0, PAGE_SIZE);
  const balances = await listBalances([...new Set(rows.flatMap((row) => row.customer?.id ?? []))]);
  return {
    hasMore: data.length > PAGE_SIZE,
    bookings: rows.map(
      (row): BookingToReview => ({
        ...withPayment(row),
        balance: (row.customer && balances.get(row.customer.id)) ?? 0,
      }),
    ),
  };
}
