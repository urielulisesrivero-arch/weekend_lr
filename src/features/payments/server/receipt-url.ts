import { createClient } from "@/shared/lib/supabase/server";

const SECONDS_VALID = 60;

/** A short-lived link to the receipt of a booking, or null. Row-level security limits who gets it. */
export async function createReceiptUrl(bookingId: string) {
  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select("receipt_path")
    .eq("id", bookingId)
    .maybeSingle<{ receipt_path: string }>();
  if (!booking) return null;
  const { data } = await supabase.storage
    .from("receipts")
    .createSignedUrl(booking.receipt_path, SECONDS_VALID);
  return data?.signedUrl ?? null;
}
