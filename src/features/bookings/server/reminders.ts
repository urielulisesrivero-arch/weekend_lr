import type { SupabaseClient } from "@supabase/supabase-js";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { hoursOn } from "@/features/schedule/domain/open-dates";
import { describeShiftsInSentence } from "@/features/schedule/domain/opening-day";
import { getSchedule } from "@/features/schedule/server/schedule";
import { sendEmails, type EmailConfig } from "@/shared/lib/email";
import { writeReminderEmail, type Reminder } from "../domain/reminder-email";

const DAY_IN_MS = 86_400_000;
/** Leaves time to finish the last batch before the 60 seconds that Vercel allows. */
const TIME_LIMIT_IN_MS = 30_000;

/**
 * Reminds the customers of their confirmed bookings of tomorrow. Returns whether it finished. The
 * database saves each booking before its email goes out, so nobody gets it twice.
 */
export async function sendReminders(supabase: SupabaseClient, config: EmailConfig) {
  const deadline = Date.now() + TIME_LIMIT_IN_MS;
  const tomorrow = new Date(Date.parse(shopToday()) + DAY_IN_MS).toISOString().slice(0, 10);
  const { days, closedDates, specialDates } = await getSchedule();
  const hours = hoursOn(tomorrow, days, closedDates, specialDates);
  // The customers of a closed day already got another email.
  if (!hours) return true;
  while (Date.now() < deadline) {
    const { data, error } = await supabase.rpc("claim_booking_reminders", { p_date: tomorrow });
    if (error) throw new Error("Could not take the bookings to remind", { cause: error });
    const reminders = data as (Reminder & { booking_id: string; email: string })[];
    if (reminders.length === 0) return true;
    const results = await sendEmails(
      config,
      reminders.map((reminder) => ({
        to: reminder.email,
        ...writeReminderEmail(reminder, tomorrow, describeShiftsInSentence(hours), config.siteUrl),
      })),
    );
    const refused = reminders.filter((_, index) => results[index] === "refused");
    if (refused.length > 0) {
      // They did not get it, so the task can take them again if someone starts it by hand.
      const released = await supabase
        .from("bookings")
        .update({ reminded_at: null })
        .in(
          "id",
          refused.map((reminder) => reminder.booking_id),
        );
      if (released.error) console.error("Could not release the reminders", released.error);
    }
    if (refused.length > 0 || results.includes("unknown")) return false;
  }
  return false;
}
