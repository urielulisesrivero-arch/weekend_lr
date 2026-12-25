"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { bookingMissionSchema, missionSchema, requestErrorMessage } from "../domain/mission";

// Row-level security lets only admins change missions.

/** Adds a mission, or updates it when there is an id. An admin approves the manual ones. */
export async function saveMission(
  id: string | null,
  manual: boolean,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["name", "goal", "points", "period"]);
  const parsed = (manual ? missionSchema : bookingMissionSchema).safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const supabase = await createClient();
  const table = supabase.from("missions");
  const { data, error } = await (
    id ? table.update(parsed.data).eq("id", id) : table.insert(parsed.data)
  ).select("id");
  if (error || data.length === 0) {
    return { message: "No pudimos guardar la misión. Intenta de nuevo.", values };
  }
  revalidatePath("/admin/missions");
  return {
    success: true,
    message: id ? "Guardamos los cambios." : `Agregamos la misión ${parsed.data.name}.`,
  };
}

export async function setMissionActive(id: string, active: boolean) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("missions")
    .update({ active })
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) {
    throw new Error("Could not change the mission", { cause: error });
  }
  revalidatePath("/admin/missions");
}

/** The database checks the person, and that the mission is active and not met yet. */
export async function requestMission(_previous: FormState, id: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_mission", { p_mission_id: id });
  revalidatePath("/points");
  if (error) return { message: requestErrorMessage(error) };
  return { success: true, message: "Listo. Sumas los puntos cuando el local lo confirme." };
}

/** The database checks that the person is an admin, and that nobody answered before. */
export async function reviewMissionRequest(
  _previous: FormState,
  { id, approve }: { id: string; approve: boolean },
): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_mission_request", {
    p_request_id: id,
    p_approve: approve,
  });
  // Also after an error, because another admin may have answered.
  revalidatePath("/admin/missions");
  if (error) return { message: requestErrorMessage(error) };
  return { success: true, message: approve ? "Sumamos los puntos." : "Rechazamos el pedido." };
}
