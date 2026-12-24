import { createClient } from "@/shared/lib/supabase/server";

/** The coming days when the signed-in customer can use the birthday discount, as YYYY-MM-DD. */
export async function listBirthdayDates(): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_birthday_dates");
  if (error) throw new Error("Could not load the birthday dates", { cause: error });
  return data;
}
