import { createClient } from "@/shared/lib/supabase/server";
import { shopToday } from "../domain/closed-date";
import type { Schedule } from "../domain/open-dates";
import { fromMonday, type OpeningDay } from "../domain/opening-day";
import type { SpecialDate } from "../domain/special-date";

export type ClosedDate = { closed_on: string; reason: string };

export async function listOpeningDays() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("opening_days")
    .select("weekday, open, first_opens, first_closes, second_opens, second_closes")
    .overrideTypes<OpeningDay[], { merge: false }>();
  if (error) throw new Error("Could not load the opening days", { cause: error });
  return fromMonday(data);
}

/** Today and later, soonest first. */
export async function listClosedDates() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("closed_dates")
    .select("closed_on, reason")
    .gte("closed_on", shopToday())
    .order("closed_on")
    .overrideTypes<ClosedDate[], { merge: false }>();
  if (error) throw new Error("Could not load the closed dates", { cause: error });
  return data;
}

/** Today and later, soonest first. */
export async function listSpecialDates() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("special_dates")
    .select("special_on, first_opens, first_closes, second_opens, second_closes")
    .gte("special_on", shopToday())
    .order("special_on")
    .overrideTypes<SpecialDate[], { merge: false }>();
  if (error) throw new Error("Could not load the special dates", { cause: error });
  return data;
}

/** Everything that decides which days are open. */
export async function getSchedule(): Promise<Schedule> {
  const [days, closed, specialDates] = await Promise.all([
    listOpeningDays(),
    listClosedDates(),
    listSpecialDates(),
  ]);
  return { days, closedDates: closed.map((item) => item.closed_on), specialDates };
}
