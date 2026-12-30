import { listPoints } from "@/features/points/server/points";
import { createClient } from "@/shared/lib/supabase/server";

export type UserRow = {
  id: string;
  full_name: string;
  /** Without an account there is no email, and the shop may not know the others. */
  phone: string | null;
  email: string | null;
  birth_date: string | null;
  role: "customer" | "admin";
  active: boolean;
  /** Only of the ones without an account, who cannot see their points. */
  points: number;
};

const PAGE_SIZE = 50;

/**
 * One page of the accounts that have every word, newest first.
 * Row-level security returns every account only to admins.
 */
export async function listUsers(words: string[], page: number) {
  const supabase = await createClient();
  const accounts = words.length
    ? supabase.rpc("search_users", { p_words: words })
    : supabase.from("profiles");
  const first = (page - 1) * PAGE_SIZE;
  const { data, error } = await accounts
    // The results of a function can only be sorted by the columns that are asked for.
    .select("id, full_name, phone, email, birth_date, role, active, created_at")
    .order("created_at", { ascending: false })
    .order("id")
    // One more than the page, to know whether there is another one.
    .range(first, first + PAGE_SIZE);
  if (error) throw new Error("Could not load the users", { cause: error });
  const found = data as Omit<UserRow, "points">[];
  const rows = found.slice(0, PAGE_SIZE);
  const points = await listPoints(rows.filter(({ email }) => !email).map(({ id }) => id));
  return {
    hasMore: found.length > PAGE_SIZE,
    users: rows.map((user): UserRow => ({ ...user, points: points.get(user.id) ?? 0 })),
  };
}
