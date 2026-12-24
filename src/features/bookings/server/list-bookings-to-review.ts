import { createClient } from "@/shared/lib/supabase/server";
import type { ReviewView } from "../domain/review";
import { withPayment, type BookingRow, type CustomerBooking } from "./list-bookings";

export type BookingToReview = CustomerBooking & {
  points: number;
  customer: { full_name: string; phone: string; birth_date: string };
};

const PAGE_SIZE = 50;

/**
 * One page of bookings. Row-level security returns every booking only to admins.
 * Confirmed bookings move to the history the day after.
 */
export async function listBookingsToReview(view: ReviewView, page: number, today: string) {
  const supabase = await createClient();
  const table = supabase.from("bookings").select(
    `id, booking_date, price_cents, points, status, birthday_year, services(name), point_movements(kind),
       customer:profiles!bookings_customer_id_fkey(full_name, phone, birth_date)`,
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
    .overrideTypes<BookingRow<BookingToReview>[], { merge: false }>();
  if (error) throw new Error("Could not load the bookings", { cause: error });
  return {
    hasMore: data.length > PAGE_SIZE,
    bookings: data.slice(0, PAGE_SIZE).map((row): BookingToReview => withPayment(row)),
  };
}
