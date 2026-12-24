import { createClient } from "@/shared/lib/supabase/server";
import type { Period } from "../domain/period";

type Sales = { bookings: number; total_cents: number };

export type Statistics = Sales & {
  points_redeemed: number;
  /** At most ten, from the most to the least sold. */
  best_days: (Sales & { booking_date: string })[];
  /** The seven days, from Monday (1) to Sunday (7). */
  weekdays: (Sales & { weekday: number })[];
};

/** The database refuses this to anyone who is not an admin. */
export async function getStatistics({ from, to }: Period) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_statistics", { p_from: from, p_to: to });
  if (error) throw new Error("Could not load the statistics", { cause: error });
  return data as Statistics;
}
