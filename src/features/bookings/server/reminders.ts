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
 * Reminds the customers of their bookings of tomorrow, confirmed or to pay at the shop. Returns
 * whether it finished. The database saves each booking before its email goes out, so nobody gets it
 * twice.
 */
export async function sendReminders(supabase: SupabaseClient, config: EmailConfig) {
  const deadline = Date.now() + TIME_LIMIT_IN_MS;
  const tomorrow = new Date(Date.parse(shopToday()) + DAY_IN_MS).toISOString().slice(0, 10);
  const { days, closedDates, specialDates } = await getSchedule();
  const hours = hoursOn(tomorrow, days, closedDates, specialDates);
  // The customers of a closed day already got another email.
  if (!hours) return true;
  let complete = true;
  while (Date.now() < deadline) {
    const { data, error } = await supabase.rpc("claim_booking_reminders", { p_date: tomorrow });
    if (error) throw new Error("Could not take the bookings to remind", { cause: error });
    const reminders = data as (Reminder & { booking_id: string; email: string })[];
    if (reminders.length === 0) return complete;
    const results = await sendEmails(
      config,
      reminders.map((reminder) => ({
        to: reminder.email,
        ...writeReminderEmail(reminder, tomorrow, describeShiftsInSentence(hours), config.siteUrl),
      })),
    );
    const refused = reminders.filter((_, index) => results[index] === "refused");
    if (refused.length > 0) {
      // They did not get it, so they can be taken again.
      const released = await supabase
        .from("bookings")
        .update({ reminded_at: null })
        .in(
          "id",
          refused.map((reminder) => reminder.booking_id),
        );
      if (released.error) console.error("Could not release the reminders", released.error);
    }
    const unclear = results.includes("unknown");
    if (unclear || refused.length > 0) complete = false;
    // One email without a clear answer also stops its batch, but the others can still go out. When
    // none was sent, the service does not work, and without an unclear one, the daily limit is over.
    if (unclear ? !results.includes("sent") : refused.length > 0) return false;
  }
  return false;
}
