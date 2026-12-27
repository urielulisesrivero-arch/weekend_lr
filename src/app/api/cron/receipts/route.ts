import { deleteUnusedReceipts } from "@/features/payments/server/delete-unused-receipts";
import { isFromCron } from "@/shared/lib/cron";
import { createServiceClient } from "@/shared/lib/supabase/service";

export const maxDuration = 60;

/** Runs once a day, as `vercel.json` says. */
export async function GET(request: Request) {
  if (!isFromCron(request)) return new Response("Unauthorized", { status: 401 });
  const supabase = createServiceClient();
  if (!supabase) return new Response("The secret key is missing", { status: 503 });
  return Response.json({ deleted: await deleteUnusedReceipts(supabase) });
}
