import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

// The parts of Supabase that the migrations rely on.
const SUPABASE_BASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create schema extensions;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    email_confirmed_at timestamptz default now(),
    raw_user_meta_data jsonb not null default '{}'
  );
  create table auth.audit_log_entries (payload json);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable
    as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id), name text,
    created_at timestamptz default now(), metadata jsonb,
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated, service_role;
  create function storage.foldername(name text) returns text[] language sql immutable
    as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;

export type TestDatabase = Awaited<ReturnType<typeof createDatabase>>;

export async function createDatabase() {
  const db = await PGlite.create({ extensions: { btree_gist } });
  await db.exec(SUPABASE_BASE);
  const folder = new URL("../../supabase/migrations/", import.meta.url);
  const files = (await readdir(folder)).filter((name) => name.endsWith(".sql")).sort();
  for (const file of files) await db.exec(await readFile(new URL(file, folder), "utf8"));

  let sequence = 0;
  const admins = new Set<string>();

  async function query<Row = Record<string, unknown>>(sql: string, params: unknown[] = []) {
    return (await db.query<Row>(sql, params)).rows;
  }

  /**
   * Runs a query the way the Supabase API would for this user, or for a visitor. The admins of
   * `createAdmin` did the second step to sign in, which is what aal2 means.
   */
  async function as<Row = Record<string, unknown>>(
    userId: string | null,
    sql: string,
    params: unknown[] = [],
    aal: "aal1" | "aal2" = userId && admins.has(userId) ? "aal2" : "aal1",
  ) {
    return db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, aal }),
      ]);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
      return (await tx.query<Row>(sql, params)).rows;
    });
  }

  async function createUser(metadata: Record<string, unknown> = {}) {
    const [user] = await query<{ id: string }>(
      "insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [
        `user${++sequence}@example.com`,
        { full_name: "Ana Prueba", phone: "+5491123456789", birth_date: "2000-05-20", ...metadata },
      ],
    );
    return user!.id;
  }

  async function createAdmin() {
    const id = await createUser({ full_name: "Admin Prueba" });
    await query("update public.profiles set role = 'admin' where id = $1", [id]);
    admins.add(id);
    return id;
  }

  return { query, as, createUser, createAdmin, close: () => db.close() };
}
