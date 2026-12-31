import { createClient } from "@/shared/lib/supabase/server";

/**
 * The coming days when the signed-in customer can use the birthday discount, as YYYY-MM-DD. With a
 * booking, it does not count as a use of the discount, to know where it can be moved.
 */
export async function listBirthdayDates(bookingId?: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(
    "list_birthday_dates",
    bookingId ? { p_booking_id: bookingId } : undefined,
  );
  if (error) throw new Error("Could not load the birthday dates", { cause: error });
  return data;
}
