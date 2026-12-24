import { createClient } from "@/shared/lib/supabase/server";
import type { BookingStatus } from "../domain/booking";

export type CustomerBooking = {
  id: string;
  booking_date: string;
  price_cents: number;
  status: BookingStatus;
  /** The year of the birthday, or null without the birthday discount. */
  birthday_year: number | null;
  services: { name: string };
};

/** Latest day first. Filters by customer because admins can read every booking. */
export async function listCustomerBookings(customerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("id, booking_date, price_cents, status, birthday_year, services(name)")
    .eq("customer_id", customerId)
    .order("booking_date", { ascending: false })
    .overrideTypes<CustomerBooking[], { merge: false }>();
  if (error) throw new Error("Could not load the bookings", { cause: error });
  return data;
}
