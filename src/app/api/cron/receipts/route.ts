import { deleteUnusedReceipts } from "@/features/payments/server/delete-unused-receipts";
import { runDailyTask } from "@/shared/lib/cron";
import { createServiceClient } from "@/shared/lib/supabase/service";

export const maxDuration = 60;

/** Runs once a day, as `vercel.json` says. */
export function GET(request: Request) {
  return runDailyTask(request, "receipts", async () => {
    const supabase = createServiceClient();
    if (!supabase) return new Response("The secret key is missing", { status: 503 });
    return Response.json({ deleted: await deleteUnusedReceipts(supabase) });
  });
}
