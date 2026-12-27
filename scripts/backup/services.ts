import { createClient } from "@supabase/supabase-js";
import pg from "pg";

/** The README explains each variable. */
export function env(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Set ${name}`);
  return value;
}

const isLocal = (url: string) => ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

/** The certificate that proves that the server is the one of Supabase. A local one has none. */
export const databaseCertificate = (url: string) =>
  isLocal(url) ? undefined : env("SUPABASE_DB_CERTIFICATE");

export async function connect(url: string) {
  const ca = databaseCertificate(url);
  const client = new pg.Client({ connectionString: url, ssl: ca ? { ca } : false });
  await client.connect();
  return client;
}

export function connectStorage() {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false },
  }).storage;
}
