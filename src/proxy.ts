import type { NextRequest } from "next/server";
import { PATH_HEADER } from "@/shared/lib/request-path";
import { refreshSession } from "@/shared/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // It replaces the one that a visitor may send.
  request.headers.set(PATH_HEADER, pathname + search);
  return refreshSession(request);
}

export const config = {
  // The haircuts and the files of the installed app are the same for everyone, so they need no
  // session.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|cortes-360/|manifest.webmanifest|sw.js|offline.html).*)",
  ],
};
