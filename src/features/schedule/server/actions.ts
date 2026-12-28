"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { closingToken, closingWarning } from "@/features/bookings/domain/closed-days";
import { listActiveBookings, notifyClosedDays } from "@/features/bookings/server/closed-days";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { closedDateSchema } from "../domain/closed-date";
import { listNewlyClosedDays, type Schedule } from "../domain/open-dates";
import { openingDaySchema } from "../domain/opening-day";
import { specialDateSchema } from "../domain/special-date";
import { getSchedule } from "./schedule";

// Row-level security lets only admins change the schedule.

const HOURS = ["first_opens", "first_closes", "second_opens", "second_closes"] as const;
const RETRY = "No pudimos guardar los cambios. Intenta de nuevo.";

export type ScheduleState = FormState & {
  /** Days with bookings would close, so the admin has to accept it first. */
  closing?: { warning: string; token: string };
};

/** Makes a change that may close days. Asks first if they have bookings, and then tells them. */
async function closeDays(
  formData: FormData,
  values: Record<string, string>,
  change: (schedule: Schedule) => Partial<Schedule>,
  save: () => Promise<{ done: string } | { failed: string }>,
): Promise<ScheduleState> {
  let closing: string[];
  try {
    const schedule = await getSchedule();
    closing = listNewlyClosedDays(schedule, { ...schedule, ...change(schedule) });
    const bookings = await listActiveBookings(closing);
    const token = closingToken(bookings);
    if (token && readFields(formData, ["accepted"]).accepted !== token) {
      return { closing: { warning: closingWarning(bookings), token }, values };
    }
  } catch (cause) {
    console.error("Could not check the bookings before closing", cause);
    return { message: RETRY, values };
  }
  const result = await save();
  if ("failed" in result) return { message: result.failed, values };
  const notice = await notifyClosedDays(closing);
  revalidatePath("/", "layout");
  return { success: true, message: result.done + notice };
}

export async function saveOpeningDay(
  weekday: number,
  _previous: ScheduleState,
  formData: FormData,
): Promise<ScheduleState> {
  const values = readFields(formData, ["open", ...HOURS]);
  // The form hides the hours of a closed day, so they keep the last ones saved.
  const parsed = values.open
    ? openingDaySchema.safeParse(values)
    : ({ success: true, data: { open: false } } as const);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  return closeDays(
    formData,
    values,
    ({ days }) => ({
      days: days.map((day) => (day.weekday === weekday ? { ...day, ...parsed.data } : day)),
    }),
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("opening_days")
        .update(parsed.data)
        .eq("weekday", weekday)
        .select("weekday");
      return error || data.length === 0 ? { failed: RETRY } : { done: "Guardamos los cambios." };
    },
  );
}

export async function addClosedDate(
  _previous: ScheduleState,
  formData: FormData,
): Promise<ScheduleState> {
  const values = readFields(formData, ["closed_on", "reason"]);
  const parsed = closedDateSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  return closeDays(
    formData,
    values,
    ({ closedDates }) => ({ closedDates: [...closedDates, parsed.data.closed_on] }),
    async () => {
      const supabase = await createClient();
      const { error } = await supabase.from("closed_dates").insert(parsed.data);
      if (!error) return { done: "Cerramos esa fecha." };
      return { failed: error.code === "23505" ? "Esa fecha ya está cerrada." : RETRY };
    },
  );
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

export async function removeSpecialDate(
  _previous: ScheduleState,
  formData: FormData,
): Promise<ScheduleState> {
  const values = readFields(formData, ["special_on"]);
  return closeDays(
    formData,
    values,
    ({ specialDates }) => ({
      specialDates: specialDates.filter((date) => date.special_on !== values.special_on),
    }),
    async () => {
      const supabase = await createClient();
      const { data, error } = await supabase
        .from("special_dates")
        .delete()
        .eq("special_on", values.special_on)
        .select("special_on");
      if (error) return { failed: RETRY };
      // Row-level security ignores who is not an admin, without an error.
      if (data.length === 0) return { failed: "Esa fecha ya no tiene un horario especial." };
      return { done: "Quitamos esa fecha." };
    },
  );
}
