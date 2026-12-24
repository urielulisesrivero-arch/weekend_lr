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
  /** Whether the payment was confirmed at some point, even if the booking changed later. */
  was_confirmed: boolean;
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
      "id, booking_date, price_cents, status, birthday_year, services(name), point_movements(kind)",
    )
    .eq("customer_id", customerId)
    .order("booking_date", { ascending: false })
    .overrideTypes<BookingRow<CustomerBooking>[], { merge: false }>();
  if (error) throw new Error("Could not load the bookings", { cause: error });
  return data.map(withPayment);
}
