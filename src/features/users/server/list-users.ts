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

/** Newest accounts first. Row-level security returns every account only to admins. */
export async function listUsers() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, phone, email, birth_date, role, active")
    .order("created_at", { ascending: false })
    .overrideTypes<UserRow[], { merge: false }>();
  if (error) throw new Error("Could not load the users", { cause: error });
  return data;
}
