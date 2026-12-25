import { createClient } from "@/shared/lib/supabase/server";
import type { Period } from "../domain/mission";

export type Mission = {
  id: string;
  name: string;
  goal: number;
  points: number;
  period: Period;
  active: boolean;
};

export type MyMission = Omit<Mission, "active"> & {
  /** Bookings that count in the current period, up to the goal. */
  progress: number;
  completed: boolean;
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
