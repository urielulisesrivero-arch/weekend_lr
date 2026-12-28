import { sendReminders } from "@/features/bookings/server/reminders";
import { isFromCron } from "@/shared/lib/cron";
import { emailConfig } from "@/shared/lib/email";
import { createServiceClient } from "@/shared/lib/supabase/service";

export const maxDuration = 60;

/** Runs once a day, as `vercel.json` says. */
export async function GET(request: Request) {
  if (!isFromCron(request)) return new Response("Unauthorized", { status: 401 });
  // Whoever unsubscribes from the sender of the news still has to get these.
  const config = emailConfig(process.env.EMAIL_FROM_BOOKINGS || process.env.EMAIL_FROM);
  const supabase = createServiceClient();
  if (!config || !supabase) return new Response("Email is not set up", { status: 503 });
  const finished = await sendReminders(supabase, config);
  return Response.json({ finished }, { status: finished ? 200 : 500 });
}
