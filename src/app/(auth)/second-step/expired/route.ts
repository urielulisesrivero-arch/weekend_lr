import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { readNextPath, withNext } from "@/features/auth/domain/next-path";
import { closeEndedSession } from "@/features/auth/server/app-code";

/** Removes from the browser a session that Supabase already closed. Pages cannot change cookies. */
export async function GET(request: NextRequest) {
  const next = readNextPath(request.nextUrl.searchParams.get("next"));
  // A link from another site cannot sign anyone out, because an open session stays.
  redirect(withNext((await closeEndedSession()) ? "/login" : "/second-step", next));
}
