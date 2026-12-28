import type { NextRequest } from "next/server";
import { contentSecurityPolicy } from "@/shared/lib/content-security-policy";
import { PATH_HEADER } from "@/shared/lib/request-path";
import { supabaseEnv } from "@/shared/lib/supabase/env";
import { refreshSession } from "@/shared/lib/supabase/proxy";

const POLICY_HEADER = "Content-Security-Policy";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // It replaces the one that a visitor may send.
  request.headers.set(PATH_HEADER, pathname + search);
  const policy = contentSecurityPolicy({
    nonce: crypto.randomUUID(),
    supabaseUrl: supabaseEnv().url,
    development: process.env.NODE_ENV === "development",
    captcha: Boolean(process.env.TURNSTILE_SITE_KEY),
  });
  // Next.js reads the nonce from the request, and adds it to its scripts.
  request.headers.set(POLICY_HEADER, policy);
  const response = await refreshSession(request);
  response.headers.set(POLICY_HEADER, policy);
  return response;
}

export const config = {
  // The haircuts and the files of the installed app are the same for everyone, so they need no
  // session.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|cortes-360/|manifest.webmanifest|sw.js|offline.html).*)",
  ],
};
