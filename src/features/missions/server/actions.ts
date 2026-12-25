"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { missionSchema } from "../domain/mission";

// Row-level security lets only admins change missions.

/** Adds a mission, or updates it when there is an id. */
export async function saveMission(
  id: string | null,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["name", "goal", "points", "period"]);
  const parsed = missionSchema.safeParse(values);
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
