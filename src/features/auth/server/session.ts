import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/shared/lib/supabase/server";

export type Profile = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  birth_date: string;
  role: "customer" | "admin";
  active: boolean;
  news_accepted_at: string | null;
};

/** The signed-in person, or null. Read once per request. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, phone, email, birth_date, role, active, news_accepted_at")
    .eq("id", auth.claims.sub)
    .maybeSingle<Profile>();
  if (error) throw new Error("Could not load the profile", { cause: error });
  return data;
});

export async function requireProfile() {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.active) redirect("/login?reason=deactivated");
  return profile;
}

export async function requireAdmin() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect("/profile");
  return profile;
}
