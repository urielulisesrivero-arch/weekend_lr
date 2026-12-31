import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Encrypter } from "age-encryption";
import type { Client } from "pg";
import {
  backupName,
  dataKey,
  DAYS_KEPT,
  fileKey,
  hasBackupOf,
  indexKey,
  type Data,
  type Index,
  type StoredFile,
} from "./layout.ts";
import { connect, connectStorage, databaseCertificate, env } from "./services.ts";
import { deleteOld, openRepository } from "./stores.ts";

// GitHub shows to everyone what this prints. Never print data, names of files, or keys.

const databaseUrl = env("SUPABASE_DB_URL");
const backups = await openRepository();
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

async function describe(database: Client): Promise<Omit<Data, "sql">> {
  const list = async <Row extends object>(sql: string) => (await database.query<Row>(sql)).rows;
  const tables = await list<{ name: string }>(
    `select format('public.%I', tablename) as name from pg_tables where schemaname = 'public'
     union all values ('auth.users'), ('auth.identities')`,
  );
  const rows: Data["rows"] = {};
  for (const { name } of tables) {
    const [count] = await list<{ rows: number }>(`select count(*)::integer as rows from ${name}`);
    rows[name] = count!.rows;
  }
  const migrations = await list<{ version: string }>(
    "select version from supabase_migrations.schema_migrations order by version",
  );
  const files = await list<StoredFile>(
    `select bucket_id as bucket, name, metadata ->> 'mimetype' as type from storage.objects
     where bucket_id in ('receipts', 'news', 'home', 'barbers') order by bucket_id, name`,
  );
  return { migrations: migrations.map(({ version }) => version), rows, files };
}

/** Everything is read as it was at the same moment, even if someone books meanwhile. */
async function readDatabase(): Promise<Data> {
  const database = await connect(databaseUrl);
  try {
    await database.query("begin isolation level repeatable read read only");
    const { rows } = await database.query<{ id: string }>("select pg_export_snapshot() as id");
    return { ...(await describe(database)), sql: await dumpDatabase(rows[0]!.id) };
  } finally {
    await database.end();
  }
}

/** Copies the ones that are not there yet, and returns how many. */
async function copyFiles(files: StoredFile[]) {
  const storage = connectStorage();
  const copied = new Set(await backups.list());
  const missing = files.filter((file) => !copied.has(fileKey(file)));
  for (const file of missing) {
    const { data, error } = await storage.from(file.bucket).download(file.name);
    if (error) throw new Error("Could not read a file", { cause: error });
    const content = new Uint8Array(await data.arrayBuffer());
    await backups.write(fileKey(file), await encrypter.encrypt(content));
  }
  return missing.length;
}

const now = new Date();
// GitHub can skip a schedule, so there are several each day. One backup is enough, except when
// someone starts it by hand.
if (process.env.GITHUB_EVENT_NAME === "schedule" && hasBackupOf(await backups.list(), now)) {
  // The one of today could have stopped while it deleted the old ones.
  const deleted = await deleteOld(backups, now, DAYS_KEPT);
  console.log(`Today already has a backup. Deleted ${deleted} old things.`);
  process.exit();
}
const name = backupName(now);
const data = await readDatabase();
await backups.write(dataKey(name), await encrypter.encrypt(JSON.stringify(data)));
const copied = await copyFiles(data.files);
const index: Index = { files: data.files.map(fileKey) };
// The last thing, so a backup that stops in the middle does not count.
await backups.write(indexKey(name), JSON.stringify(index));
const deleted = await deleteOld(backups, now, DAYS_KEPT);
console.log(`Backup ${name}: ${data.files.length} files, ${copied} of them new.`);
console.log(`Deleted ${deleted} things that are not needed anymore.`);
