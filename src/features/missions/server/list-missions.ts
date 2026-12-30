import { createClient } from "@/shared/lib/supabase/server";
import type { Period } from "../domain/mission";

export type Mission = {
  id: string;
  name: string;
  /** Paid bookings to reach, or null when an admin approves it. */
  goal: number | null;
  points: number;
  period: Period;
  active: boolean;
};

export type MyMission = Omit<Mission, "active"> & {
  /** Bookings that count in the current period, up to the goal. */
  progress: number;
  completed: boolean;
  /** The customer said that they did it, and an admin has to answer. */
  requested: boolean;
};

/** Every mission. Row-level security returns them only to admins. */
export async function listMissions() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("missions")
    .select("id, name, goal, points, period, active")
    .order("created_at")
    .overrideTypes<Mission[], { merge: false }>();
  if (error) throw new Error("Could not load the missions", { cause: error });
  return data;
}

/** The active missions, with the progress of the person who is signed in. */
export async function listMyMissions() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_my_missions");
  if (error) throw new Error("Could not load the missions", { cause: error });
  return data as MyMission[];
}

export type MissionRequest = {
  id: string;
  points: number;
  created_at: string;
  mission: { name: string };
  customer: { full_name: string; phone: string | null };
};

/** What customers say they did, oldest first. */
export async function listMissionRequests() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mission_requests")
    .select(
      `id, points, created_at, mission:missions(name),
       customer:profiles!mission_requests_customer_id_fkey(full_name, phone)`,
    )
    .eq("status", "pending")
    .order("created_at")
    .overrideTypes<MissionRequest[], { merge: false }>();
  if (error) throw new Error("Could not load the mission requests", { cause: error });
  return data;
}

/** How many of them there are. Zero if it fails, because the menu works without it. */
export async function countMissionRequests() {
  const supabase = await createClient();
  const { count } = await supabase
    .from("mission_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return count ?? 0;
}
