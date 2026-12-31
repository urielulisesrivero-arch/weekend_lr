import { randomUUID } from "node:crypto";
import { exec, execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { generateIdentity, identityToRecipient } from "age-encryption";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  dataKey,
  fileKey,
  finishedBackups,
  indexKey,
  partKey,
} from "../../scripts/backup/layout.ts";
import { connect, connectStorage, env } from "../../scripts/backup/services.ts";
import { openFolder, openRepository } from "../../scripts/backup/stores.ts";
import { startFakeGitHub } from "./fake-github.ts";

// This deletes everything in the local Supabase. The backups go to a GitHub that is not real.

const RECEIPT = "%PDF-1.4 backup";
const PHOTO = "a photo of the home page";
const PERSON = { email: `ana-${randomUUID()}@example.com`, password: "test-password" };
let github: Awaited<ReturnType<typeof startFakeGitHub>>;
let folder: string;
let database: Awaited<ReturnType<typeof connect>>;
let storage: ReturnType<typeof connectStorage>;
let customer: string;
let receipt: string;
const photo = randomUUID();
const BARBER_PHOTO = "a photo of a barber";
const barberPhoto = randomUUID();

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
  github = await startFakeGitHub("owner/backups", "token");
  folder = await mkdtemp(join(tmpdir(), "backups-"));
  const privateKey = await generateIdentity();
  Object.assign(process.env, {
    SUPABASE_DB_URL: local.DB_URL,
    SUPABASE_URL: local.API_URL,
    SUPABASE_SECRET_KEY: local.SECRET_KEY,
    GITHUB_API_URL: github.url,
    BACKUP_REPOSITORY: "owner/backups",
    BACKUP_TOKEN: "token",
    BACKUP_PRIVATE_KEY: privateKey,
    BACKUP_PUBLIC_KEY: await identityToRecipient(privateKey),
  });
  database = await connect(env("SUPABASE_DB_URL"));
  storage = connectStorage();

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
  await database.query(
    `insert into public.home_photos (id, alt, position)
     select $1, 'Un corte', coalesce(max(position), 0) + 1 from public.home_photos`,
    [photo],
  );
  const home = await storage
    .from("home")
    .upload(`${photo}.jpg`, PHOTO, { contentType: "image/jpeg" });
  if (home.error) throw home.error;
  await database.query(
    `insert into public.barbers (name, photo_id, position)
     select 'Lucas', $1, coalesce(max(position), 0) + 1 from public.barbers`,
    [barberPhoto],
  );
  const barbers = await storage
    .from("barbers")
    .upload(`${barberPhoto}.jpg`, BARBER_PHOTO, { contentType: "image/jpeg" });
  if (barbers.error) throw barbers.error;
});
afterAll(async () => {
  await github.stop();
  await rm(folder, { recursive: true });
  await database.end();
});

it("every bucket is one that the backup copies", async () => {
  const { rows } = await database.query<{ id: string }>(
    "select id from storage.buckets order by id",
  );
  // A new one also goes in `backup.ts`, and in the test below.
  expect(rows.map(({ id }) => id)).toEqual(["barbers", "home", "news", "receipts"]);
});

it("a backup is encrypted, and brings everything back without GitHub", async () => {
  // An old day, with a file that nothing else has.
  const repository = await openRepository();
  const oldName = "2020-01-01T07-23-00Z";
  const oldFile = fileKey({ bucket: "receipts", name: "old.pdf" });
  await repository.write(oldFile, "old");
  await repository.write(dataKey(oldName), "old");
  await repository.write(indexKey(oldName), JSON.stringify({ files: [oldFile] }));

  const before = await readEverything();
  const { stdout, stderr } = await run("backup");
  // GitHub shows it to everyone.
  expect(stdout + stderr).not.toContain(customer);
  // The files are only copied once.
  expect((await run("backup")).stdout).toContain(" 0 of them new");
  // The other schedules of the day only delete what the first one could not.
  await (await openRepository()).write(dataKey(oldName), "old");
  process.env.GITHUB_EVENT_NAME = "schedule";
  expect((await run("backup")).stdout).toContain("already has a backup. Deleted 1 old");
  delete process.env.GITHUB_EVENT_NAME;

  process.env.BACKUP_FOLDER = folder;
  // A copy that stopped in the middle.
  const part = partKey(dataKey(oldName));
  await writeFile(join(folder, part), "half");
  await run("download");
  delete process.env.BACKUP_FOLDER;
  const inGitHub = await (await openRepository()).list();
  const disk = await openFolder(folder);
  const onDisk = await disk.list();
  const receiptKey = fileKey({ bucket: "receipts", name: receipt });
  const [first, last] = finishedBackups(inGitHub);
  expect(inGitHub).toContain(receiptKey);
  expect(inGitHub).not.toContain(oldFile);
  expect(finishedBackups(inGitHub)).toEqual([first, last]);
  expect(onDisk.sort()).toEqual(
    [...inGitHub.filter((key) => !key.startsWith(first!)), "code.zip"].sort(),
  );
  for (const key of onDisk) {
    const content = Buffer.from(await disk.read(key));
    if (key.endsWith(".age")) expect(content.toString("latin1")).toMatch(/^age-encryption\.org/);
    expect(content.includes(customer) || content.includes(RECEIPT)).toBe(false);
  }

  await expect(run("restore")).rejects.toThrow("already has accounts");

  await deleteFiles("receipts");
  await deleteFiles("news");
  await deleteFiles("home");
  await deleteFiles("barbers");
  await database.query("delete from auth.users");
  await database.query(
    "delete from public.services where not exists (select 1 from public.bookings)",
  );
  expect(await readEverything()).not.toEqual(before);

  await expect(run("restore", "2020-01-01")).rejects.toThrow("There is no backup of that day");
  // It can run again after it stops in the middle.
  await (await openRepository()).remove(receiptKey);
  await expect(run("restore")).rejects.toThrow("do not have");

  await github.stop();
  process.env.BACKUP_FOLDER = folder;
  await run("restore", last!.slice(0, 10));
  expect(await readEverything()).toEqual(before);
  const { data } = await storage.from("receipts").download(receipt);
  expect(await data!.text()).toBe(RECEIPT);
  expect(data!.type).toBe("application/pdf");
  const home = await storage.from("home").download(`${photo}.jpg`);
  expect(await home.data!.text()).toBe(PHOTO);
  const barbers = await storage.from("barbers").download(`${barberPhoto}.jpg`);
  expect(await barbers.data!.text()).toBe(BARBER_PHOTO);
  expect((await connectAuth().signInWithPassword(PERSON)).error).toBeNull();
});
