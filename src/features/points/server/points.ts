import { createClient } from "@/shared/lib/supabase/server";
import type { MovementKind, RedemptionStatus } from "../domain/points";

export type Reward = { id: string; points: number; discount_percent: number };
export type Redemption = { code: string; discount_percent: number; status: RedemptionStatus };
export type Movement = { id: string; kind: MovementKind; points: number; created_at: string };

export async function listRewards() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rewards")
    .select("id, points, discount_percent")
    .order("points")
    .overrideTypes<Reward[], { merge: false }>();
  if (error) throw new Error("Could not load the rewards", { cause: error });
  return data;
}

// Admins can read the points of everyone, so the next queries filter by customer.

export async function getBalance(customerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("points_balances")
    .select("points")
    .eq("customer_id", customerId)
    .overrideTypes<{ points: number }[], { merge: false }>();
  if (error) throw new Error("Could not load the points", { cause: error });
  // Customers without movements have no row.
  return data[0]?.points ?? 0;
}

/** The points of these customers. The ones without movements are missing. */
export async function listPoints(customerIds: string[]) {
  if (customerIds.length === 0) return new Map<string, number>();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("points_balances")
    .select("customer_id, points")
    .in("customer_id", customerIds)
    .overrideTypes<{ customer_id: string; points: number }[], { merge: false }>();
  if (error) throw new Error("Could not load the points", { cause: error });
  return new Map(data.map((item) => [item.customer_id, item.points]));
}

/** Latest first. */
export async function listRedemptions(customerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("redemptions")
    .select("code, discount_percent, status")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .overrideTypes<Redemption[], { merge: false }>();
  if (error) throw new Error("Could not load the codes", { cause: error });
  return data;
}

/** Latest first. */
export async function listMovements(customerId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("point_movements")
    .select("id, kind, points, created_at")
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false })
    .overrideTypes<Movement[], { merge: false }>();
  if (error) throw new Error("Could not load the points history", { cause: error });
  return data;
}

export type CodeDetails = Redemption & {
  points: number;
  customer: { full_name: string; phone: string | null };
  /** The booking that used the code, or null when no booking did. */
  booking: { booking_date: string } | null;
};

/** The code of any customer, or null. Row-level security returns it only to admins. */
export async function getCode(code: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("redemptions")
    .select(
      `code, points, discount_percent, status,
       customer:profiles!redemptions_customer_id_fkey(full_name, phone),
       booking:bookings!redemptions_booking_id_fkey(booking_date)`,
    )
    .eq("code", code)
    // Codes stay for the statistics when the data of their customer is deleted.
    .not("customer_id", "is", null)
    .maybeSingle<CodeDetails>();
  if (error) throw new Error("Could not load the code", { cause: error });
  return data;
}
