"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { closedDateSchema } from "../domain/closed-date";
import { openingDaySchema } from "../domain/opening-day";

// Row-level security lets only admins change the schedule.

const RETRY = "No pudimos guardar los cambios. Intenta de nuevo.";

export async function saveOpeningDay(
  weekday: number,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, [
    "open",
    "first_opens",
    "first_closes",
    "second_opens",
    "second_closes",
  ]);
  const parsed = openingDaySchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("opening_days")
    .update(parsed.data)
    .eq("weekday", weekday)
    .select("weekday");
  if (error || data.length === 0) return { message: RETRY, values };
  revalidatePath("/", "layout");
  return { success: true, message: "Guardamos los cambios." };
}

export async function addClosedDate(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = readFields(formData, ["closed_on", "reason"]);
  const parsed = closedDateSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("closed_dates").insert(parsed.data);
  if (error) {
    const isDuplicate = error.code === "23505";
    return { message: isDuplicate ? "Esa fecha ya está cerrada." : RETRY, values };
  }
  revalidatePath("/", "layout");
  return { success: true, message: "Cerramos esa fecha." };
}

export async function removeClosedDate(date: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("closed_dates").delete().eq("closed_on", date);
  if (error) throw new Error("Could not reopen the date", { cause: error });
  revalidatePath("/", "layout");
}
