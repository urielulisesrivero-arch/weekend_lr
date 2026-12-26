import { createClient } from "@/shared/lib/supabase/server";

export type UserRow = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  birth_date: string;
  role: "customer" | "admin";
  active: boolean;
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
  const users = data as UserRow[];
  return { hasMore: users.length > PAGE_SIZE, users: users.slice(0, PAGE_SIZE) };
}
