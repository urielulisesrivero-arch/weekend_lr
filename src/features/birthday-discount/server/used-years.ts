import { createClient } from "@/shared/lib/supabase/server";

/** The years of the birthdays whose discount this customer has already used. */
export async function listUsedBirthdayYears(customerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("birthday_year")
    .eq("customer_id", customerId)
    .not("birthday_year", "is", null)
    .not("status", "in", "(rejected,cancelled)")
    .overrideTypes<{ birthday_year: number }[], { merge: false }>();
  if (error) throw new Error("Could not load the birthday discounts", { cause: error });
  return data.map((booking) => booking.birthday_year);
}
