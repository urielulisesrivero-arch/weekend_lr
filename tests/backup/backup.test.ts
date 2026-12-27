import { randomUUID } from "node:crypto";
import { exec, execFile } from "node:child_process";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { generateIdentity, identityToRecipient } from "age-encryption";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  databaseKey,
  fileKey,
  finishedBackups,
  manifestKey,
  type Manifest,
} from "../../scripts/backup/layout.ts";
import { connect, connectStorage, env, openBackups } from "../../scripts/backup/services.ts";

// This deletes everything in the local Supabase. The backups go to a bucket there, which works like S3.

const BUCKET = "test-backups";
const RECEIPT = "%PDF-1.4 backup";
const PERSON = { email: `ana-${randomUUID()}@example.com`, password: "test-password" };
let database: Awaited<ReturnType<typeof connect>>;
let storage: ReturnType<typeof connectStorage>;
let customer: string;
let receipt: string;

const connectAuth = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false },
  }).auth;
const run = (script: string, ...options: string[]) =>
  promisify(execFile)(process.execPath, [`scripts/backup/${script}.ts`, ...options]);

async function deleteFiles(bucket: string) {
  const { rows } = await database.query<{ name: string }>(
    "select name from storage.objects where bucket_id = $1",
    [bucket],
  );
  if (rows.length > 0) await storage.from(bucket).remove(rows.map(({ name }) => name));
}

/** Every row, to compare it. */
async function readEverything() {
  const { rows: tables } = await database.query<{ name: string }>(
    `select format('public.%I', tablename) as name from pg_tables where schemaname = 'public'
     union all values ('auth.users'), ('auth.identities') order by 1`,
  );
  const everything: Record<string, unknown[]> = {};
  for (const { name } of tables) {
    const { rows } = await database.query(`select t::text from ${name} t order by 1`);
    everything[name] = rows;
  }
  return everything;
}

beforeAll(async () => {
  // Never the settings of the shell, which could be the ones of a real project.
  const { stdout } = await promisify(exec)("npx supabase status -o json");
  const local = JSON.parse(stdout) as Record<string, string>;
  const privateKey = await generateIdentity();
  Object.assign(process.env, {
    SUPABASE_DB_URL: local.DB_URL,
    SUPABASE_URL: local.API_URL,
    SUPABASE_SECRET_KEY: local.SECRET_KEY,
    BACKUP_ENDPOINT: local.STORAGE_S3_URL,
    BACKUP_REGION: local.S3_PROTOCOL_REGION,
    BACKUP_ACCESS_KEY_ID: local.S3_PROTOCOL_ACCESS_KEY_ID,
    BACKUP_SECRET_ACCESS_KEY: local.S3_PROTOCOL_ACCESS_KEY_SECRET,
    BACKUP_BUCKET: BUCKET,
    BACKUP_PRIVATE_KEY: privateKey,
    BACKUP_PUBLIC_KEY: await identityToRecipient(privateKey),
  });
  database = await connect(env("SUPABASE_DB_URL"));
  storage = connectStorage();
  await storage.createBucket(BUCKET);
  await deleteFiles(BUCKET);

  const account = await connectAuth().admin.createUser({
    ...PERSON,
    email_confirm: true,
    // Something that is hard to write as SQL.
    user_metadata: {
      full_name: "Ana O'Ñandú \\ \n $1 Paz",
      phone: "+5491123456789",
      birth_date: "2000-05-20",
    },
  });
  if (account.error) throw account.error;
  customer = account.data.user.id;
  receipt = `${customer}/${randomUUID()}.pdf`;
  await database.query(
    `insert into public.bookings
       (customer_id, service_id, booking_date, status, price_cents, points, receipt_path)
     select $1, id, '2026-01-06', 'confirmed', 1500000, 100, $2 from public.services limit 1`,
    [customer, receipt],
  );
  const { error } = await storage
    .from("receipts")
    .upload(receipt, RECEIPT, { contentType: "application/pdf" });
  if (error) throw error;
});
afterAll(async () => {
  await deleteFiles(BUCKET);
  await storage.deleteBucket(BUCKET);
  await database.end();
});

it("a backup is encrypted, and brings everything back to an empty project", async () => {
  const backups = openBackups();
  // An old day, with a file that nothing else has.
  const old = { bucket: "receipts", name: "old.pdf", type: "application/pdf" };
  const manifest: Manifest = { migrations: [], rows: {}, files: [old] };
  await backups.write(manifestKey("2020-01-01"), JSON.stringify(manifest));
  await backups.write(databaseKey("2020-01-01"), "old");
  await backups.write(fileKey(old), "old");

  const before = await readEverything();
  const { stdout, stderr } = await run("backup");
  // GitHub shows it to everyone.
  expect(stdout + stderr).not.toContain(customer);
  const keys = await backups.list("backups/");
  const [name] = finishedBackups(keys);
  expect(keys.sort()).toEqual([databaseKey(name!), manifestKey(name!)]);
  const files = await backups.list("files/");
  expect(files).toContain(fileKey({ bucket: "receipts", name: receipt }));
  expect(files).not.toContain(fileKey(old));
  for (const key of [databaseKey(name!), fileKey({ bucket: "receipts", name: receipt })]) {
    const content = Buffer.from(await backups.read(key));
    expect(content.toString("latin1")).toMatch(/^age-encryption\.org/);
    expect(content.includes(customer) || content.includes(RECEIPT)).toBe(false);
  }
  // The files are only copied once.
  expect((await run("backup")).stdout).toContain(" 0 of them new");
  expect(finishedBackups(await backups.list("backups/"))).toHaveLength(2);

  await expect(run("restore")).rejects.toThrow("already has accounts");

  await deleteFiles("receipts");
  await deleteFiles("news");
  await database.query("delete from auth.users");
  await database.query(
    "delete from public.services where not exists (select 1 from public.bookings)",
  );
  expect(await readEverything()).not.toEqual(before);

  await expect(run("restore", "2020-01-01")).rejects.toThrow("There is no backup of that day");
  // It can run again after it stops in the middle.
  const key = fileKey({ bucket: "receipts", name: receipt });
  const content = await backups.read(key);
  await backups.remove(key);
  await expect(run("restore")).rejects.toThrow();
  await backups.write(key, content);
  await run("restore", name!.slice(0, 10));
  expect(await readEverything()).toEqual(before);
  const { data } = await storage.from("receipts").download(receipt);
  expect(await data!.text()).toBe(RECEIPT);
  expect(data!.type).toBe("application/pdf");
  expect((await connectAuth().signInWithPassword(PERSON)).error).toBeNull();
});
