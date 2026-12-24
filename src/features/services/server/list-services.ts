import { createClient } from "@/shared/lib/supabase/server";

export type Service = {
  id: string;
  name: string;
  price_cents: number;
  points: number;
  active: boolean;
};

export async function listServices() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("services")
    .select("id, name, price_cents, points, active")
    .order("name")
    .overrideTypes<Service[], { merge: false }>();
  if (error) throw new Error("Could not load the services", { cause: error });
  return data;
}
