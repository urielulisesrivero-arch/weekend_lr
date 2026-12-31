import { shopToday } from "@/features/schedule/domain/closed-date";
import { createClient } from "@/shared/lib/supabase/server";
import type { BookedServices, BookingPayment } from "../domain/booking";

export type CustomerBooking = BookingPayment &
  BookedServices & {
    id: string;
    booking_date: string;
    price_cents: number;
    points: number;
    /** How many times the customer changed its day. */
    moves: number;
    /** The year of the birthday, or null without the birthday discount. */
    birthday_year: number | null;
    /** Why it was rejected. Null in the rest, and in the ones rejected before reasons existed. */
    rejection_reason: string | null;
    /** What the balance did not cover, in cents, until it is paid or covered. */
    balance_due_cents: number;
  };

/** A booking as the database returns it, with `point_movements(kind)`. */
export type BookingRow<Booking extends CustomerBooking> = Omit<Booking, "was_confirmed"> & {
  point_movements: { kind: string }[];
};

/** Confirming a booking always adds a movement, and nothing deletes it. */
export function withPayment<Row extends { point_movements: { kind: string }[] }>(row: Row) {
  const { point_movements, ...booking } = row;
  return {
    ...booking,
    was_confirmed: point_movements.some(({ kind }) => kind === "booking_earned"),
  };
}

/** Latest day first. Filters by customer because admins can read every booking. */
export async function listCustomerBookings(customerId: string): Promise<CustomerBooking[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, booking_date, price_cents, points, moves, status, birthday_year, paid_with_balance, pay_at_shop, rejection_reason, balance_due_cents, services(name), booking_companions(services(name)), point_movements(kind)",
    )
    .eq("customer_id", customerId)
    .order("booking_date", { ascending: false })
    .order("position", { referencedTable: "booking_companions" })
    .overrideTypes<BookingRow<CustomerBooking>[], { merge: false }>();
  if (error) throw new Error("Could not load the bookings", { cause: error });
  return data.map(withPayment);
}

/** The ones that count for `MAX_PENDING`. */
export async function countPendingBookings(customerId: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", customerId)
    .eq("status", "pending")
    .gte("booking_date", shopToday());
  if (error) throw new Error("Could not count the pending bookings", { cause: error });
  return count ?? 0;
}

/** Whether the customer has a booking to come that they pay at the shop. They can have only one. */
export async function hasUnpaidBooking(customerId: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("customer_id", customerId)
    .eq("status", "pending")
    .eq("pay_at_shop", true)
    .gte("booking_date", shopToday());
  if (error) throw new Error("Could not look for an unpaid booking", { cause: error });
  return (count ?? 0) > 0;
}
