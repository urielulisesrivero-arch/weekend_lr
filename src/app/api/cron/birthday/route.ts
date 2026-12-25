import { birthdayMessage } from "@/features/news/domain/message";
import { deliver } from "@/features/news/server/deliver";
import { emailConfig } from "@/shared/lib/email";
import { createServiceClient } from "@/shared/lib/supabase/service";

export const maxDuration = 60;

/** Vercel calls it once a day, as `vercel.json` says, with CRON_SECRET in the header. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const config = emailConfig();
  const supabase = createServiceClient();
  if (!config || !supabase) return new Response("Email is not set up", { status: 503 });
  const finished = await deliver(supabase, config, birthdayMessage(config.siteUrl), () =>
    supabase.rpc("claim_birthday_batch"),
  );
  return Response.json({ finished }, { status: finished ? 200 : 500 });
}
