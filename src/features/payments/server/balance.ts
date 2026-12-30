import { z } from "zod";
import { createClient } from "@/shared/lib/supabase/server";

export type BalanceMovement = {
  id: string;
  kind: "booking_returned" | "booking_paid" | "booking_collected" | "note";
  amount_cents: number;
  note: string | null;
  created_at: string;
  booking: { booking_date: string } | null;
  /** Null when it was made in Supabase, or when that account no longer exists. */
  author: { full_name: string } | null;
};

/** In cents. Below zero, the customer owes money. */
export async function getMyBalance() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_balance");
  if (error) throw new Error("Could not load the balance", { cause: error });
  return data as number;
}

// Row-level security returns the next data only to admins.

/** The balances that are not zero, by customer. */
export async function listBalances(customerIds: string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("balances")
    .select("customer_id, balance_cents")
    .in("customer_id", customerIds)
    .overrideTypes<{ customer_id: string; balance_cents: number }[], { merge: false }>();
  if (error) throw new Error("Could not load the balances", { cause: error });
  return new Map(data.map((item) => [item.customer_id, item.balance_cents]));
}

/** The customer with their balance and its history, latest first. Null when there is no such customer. */
export async function getAccount(customerId: string) {
  if (!z.guid().safeParse(customerId).success) return null;
  const supabase = await createClient();
  const [profile, movements, balances] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, phone, email, birth_date, role")
      .eq("id", customerId)
      .maybeSingle<{
        id: string;
        full_name: string;
        phone: string | null;
        /** Null without an account. */
        email: string | null;
        birth_date: string | null;
        role: "customer" | "admin";
      }>(),
    supabase
      .from("balance_movements")
      .select(
        `id, kind, amount_cents, note, created_at, booking:bookings(booking_date),
         author:profiles!balance_movements_created_by_fkey(full_name)`,
      )
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .overrideTypes<BalanceMovement[], { merge: false }>(),
    listBalances([customerId]),
  ]);
  const error = profile.error ?? movements.error;
  if (error) throw new Error("Could not load the account", { cause: error });
  if (!profile.data) return null;
  return {
    ...profile.data,
    balance: balances.get(customerId) ?? 0,
    movements: movements.data ?? [],
  };
}
