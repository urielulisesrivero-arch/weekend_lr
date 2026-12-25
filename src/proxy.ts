import type { NextRequest } from "next/server";
import { refreshSession } from "@/shared/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return refreshSession(request);
}

export const config = {
  // The files of the installed app are the same for everyone, so they need no session.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|offline.html).*)",
  ],
};
