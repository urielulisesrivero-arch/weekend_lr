import type { BookingStatus } from "@/features/bookings/domain/booking";
import { createClient } from "@/shared/lib/supabase/server";

export type Visit = {
  id: string;
  booking_date: string;
  price_cents: number;
  points: number;
  status: BookingStatus;
  services: { name: string };
  /** Who recorded it, or who took it back. Null when that account was deleted. */
  admin: { full_name: string } | null;
};

const LATEST = 20;

/** The latest visits of a customer. Row-level security returns them only to admins. */
export async function listVisits(customerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, booking_date, price_cents, points, status, services(name), admin:profiles!bookings_reviewed_by_fkey(full_name)",
    )
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .limit(LATEST)
    .overrideTypes<Visit[], { merge: false }>();
  if (error) throw new Error("Could not load the visits", { cause: error });
  return data;
}
