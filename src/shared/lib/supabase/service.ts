import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

/** Skips row-level security. Only for work without a signed-in person. Null without its key. */
export function createServiceClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  return createClient(supabaseEnv().url, key, { auth: { persistSession: false } });
}
