import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Encrypter } from "age-encryption";
import type { Client } from "pg";
import {
  backupName,
  databaseKey,
  fileKey,
  finishedBackups,
  manifestKey,
  oldBackupKeys,
  unneededFileKeys,
  type Manifest,
  type StoredFile,
} from "./layout.ts";
import { connect, connectStorage, databaseCertificate, env, openBackups } from "./services.ts";

// GitHub shows to everyone what this prints. Never print data, names of files, or keys.

const databaseUrl = env("SUPABASE_DB_URL");
const backups = openBackups();
const encrypter = new Encrypter();
encrypter.addRecipient(env("BACKUP_PUBLIC_KEY"));

/** The data of the site, and the accounts with their passwords, which Supabase saves apart. */
const TABLES = ["public.*", "auth.users", "auth.identities"];

/** The rows as SQL. The migrations have the rest. */
async function dumpDatabase(snapshot: string) {
  // In a container, because pg_dump cannot be older than the database.
  const script = `
    if [ -n "$CERTIFICATE" ]; then
      echo "$CERTIFICATE" > /tmp/ca.crt
      export PGSSLMODE=verify-full PGSSLROOTCERT=/tmp/ca.crt
    fi
    exec pg_dump --dbname "$DATABASE_URL" --data-only --column-inserts --rows-per-insert 500 "$@"`;
  const container = ["run", "--rm", "--network", "host", "-e", "DATABASE_URL", "-e", "CERTIFICATE"];
  const options = [`--snapshot=${snapshot}`, ...TABLES.map((table) => `--table=${table}`)];
  const { stdout } = await promisify(execFile)(
    "docker",
    [...container, "postgres:17-alpine", "sh", "-c", script, "sh", ...options],
    {
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        CERTIFICATE: databaseCertificate(databaseUrl) ?? "",
      },
      maxBuffer: 1024 ** 3,
    },
  ).catch((error: { stderr?: string }) => {
    // The original error has the rows that it already read.
    throw new Error(`Could not read the database: ${error.stderr}`);
  });
  return stdout;
}

async function describe(database: Client): Promise<Manifest> {
  const list = async <Row extends object>(sql: string) => (await database.query<Row>(sql)).rows;
  const tables = await list<{ name: string }>(
    `select format('public.%I', tablename) as name from pg_tables where schemaname = 'public'
     union all values ('auth.users'), ('auth.identities')`,
  );
  const rows: Manifest["rows"] = {};
  for (const { name } of tables) {
    const [count] = await list<{ rows: number }>(`select count(*)::integer as rows from ${name}`);
    rows[name] = count!.rows;
  }
  const migrations = await list<{ version: string }>(
    "select version from supabase_migrations.schema_migrations order by version",
  );
  const files = await list<StoredFile>(
    `select bucket_id as bucket, name, metadata ->> 'mimetype' as type from storage.objects
     where bucket_id in ('receipts', 'news') order by bucket_id, name`,
  );
  return { migrations: migrations.map(({ version }) => version), rows, files };
}

/** Everything is read as it was at the same moment, even if someone books meanwhile. */
async function readDatabase() {
  const database = await connect(databaseUrl);
  try {
    await database.query("begin isolation level repeatable read read only");
    const { rows } = await database.query<{ id: string }>("select pg_export_snapshot() as id");
    return { manifest: await describe(database), dump: await dumpDatabase(rows[0]!.id) };
  } finally {
    await database.end();
  }
}

/** Copies the ones that are not there yet, and returns how many. */
async function copyFiles(files: StoredFile[]) {
  const storage = connectStorage();
  const copied = new Set(await backups.list("files/"));
  const missing = files.filter((file) => !copied.has(fileKey(file)));
  for (const file of missing) {
    const { data, error } = await storage.from(file.bucket).download(file.name);
    if (error) throw new Error("Could not read a file", { cause: error });
    const content = new Uint8Array(await data.arrayBuffer());
    await backups.write(fileKey(file), await encrypter.encrypt(content));
  }
  return missing.length;
}

async function readManifest(name: string) {
  return JSON.parse(new TextDecoder().decode(await backups.read(manifestKey(name)))) as Manifest;
}

/** Only runs after a backup that worked, so there is always one. Returns how many things it deleted. */
async function deleteOld() {
  const keys = await backups.list("backups/");
  const old = oldBackupKeys(keys, now);
  for (const key of old) await backups.remove(key);
  const kept = finishedBackups(keys.filter((key) => !old.includes(key)));
  const files = unneededFileKeys(
    await backups.list("files/"),
    await Promise.all(kept.map(readManifest)),
  );
  for (const key of files) await backups.remove(key);
  return old.length + files.length;
}

const now = new Date();
const name = backupName(now);
const { manifest, dump } = await readDatabase();
await backups.write(databaseKey(name), await encrypter.encrypt(dump));
const copied = await copyFiles(manifest.files);
await backups.write(manifestKey(name), JSON.stringify(manifest));
const deleted = await deleteOld();
console.log(`Backup ${name}: ${manifest.files.length} files, ${copied} of them new.`);
console.log(`Deleted ${deleted} things that are not needed anymore.`);
