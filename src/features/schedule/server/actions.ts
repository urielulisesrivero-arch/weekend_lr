"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { closedDateSchema } from "../domain/closed-date";
import { openingDaySchema } from "../domain/opening-day";
import { specialDateSchema } from "../domain/special-date";

// Row-level security lets only admins change the schedule.

const HOURS = ["first_opens", "first_closes", "second_opens", "second_closes"] as const;
const RETRY = "No pudimos guardar los cambios. Intenta de nuevo.";

export async function saveOpeningDay(
  weekday: number,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["open", ...HOURS]);
  // The form hides the hours of a closed day, so they keep the last ones saved.
  const parsed = values.open
    ? openingDaySchema.safeParse(values)
    : ({ success: true, data: { open: false } } as const);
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

export async function addSpecialDate(_previous: FormState, formData: FormData): Promise<FormState> {
  const values = readFields(formData, ["special_on", ...HOURS]);
  const parsed = specialDateSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const supabase = await createClient();
  const closed = await supabase
    .from("closed_dates")
    .select("closed_on")
    .eq("closed_on", parsed.data.special_on);
  if (closed.error) return { message: RETRY, values };
  // A closed date wins, so the new hours would have no effect.
  if (closed.data.length > 0) {
    return { message: "Esa fecha está en Fechas cerradas. Primero vuelve a abrirla.", values };
  }
  const { error } = await supabase.from("special_dates").insert(parsed.data);
  if (error) {
    const isDuplicate = error.code === "23505";
    return {
      message: isDuplicate
        ? "Esa fecha ya tiene un horario especial. Quítalo para poner otro."
        : RETRY,
      values,
    };
  }
  revalidatePath("/", "layout");
  return { success: true, message: "Abrimos esa fecha." };
}

export async function removeSpecialDate(date: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("special_dates").delete().eq("special_on", date);
  if (error) throw new Error("Could not remove the special date", { cause: error });
  revalidatePath("/", "layout");
}
