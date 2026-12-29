import { createClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { authFetch } from "./auth-fetch";
import { supabaseEnv } from "./env";

/**
 * For actions that must not write cookies. The usual client writes one when Supabase accepts to send
 * an email and removes it when it does not, which would tell who has an account.
 */
export async function createAnonymousClient() {
  const { url, key } = supabaseEnv();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: authFetch(await headers()) },
  });
}
