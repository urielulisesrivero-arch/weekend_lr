import { Decrypter } from "age-encryption";
import { dataKey, fileKey, finishedBackups, type Data } from "./layout.ts";
import { connect, connectStorage, env } from "./services.ts";
import { openFolder, openRepository } from "./stores.ts";

// Restores a backup in an empty project: the last one, or the last one of the day in the command.

// From the disk, if there is one. It does not need GitHub.
const folder = process.env.BACKUP_FOLDER;
const backups = folder ? await openFolder(folder) : await openRepository();
const decrypter = new Decrypter();
decrypter.addIdentity(env("BACKUP_PRIVATE_KEY"));

const names = finishedBackups(await backups.list());
const name = names.findLast((item) => item.startsWith(process.argv[2] ?? ""));
if (!name) throw new Error(`There is no backup of that day. There are: ${names.join(", ")}`);
const data = JSON.parse(await decrypter.decrypt(await backups.read(dataKey(name)), "text")) as Data;

const checking = await connect(env("SUPABASE_DB_URL"));
const { rows: accounts } = await checking.query("select 1 from auth.users limit 1");
const { rows: migrations } = await checking.query<{ version: string }>(
  "select version from supabase_migrations.schema_migrations order by version",
);
await checking.end();
if (accounts.length > 0) throw new Error("This project already has accounts. Use an empty one.");
if (migrations.map(({ version }) => version).join() !== data.migrations.join()) {
  throw new Error(
    `Apply the same migrations that the backup had. The last one is ${data.migrations.at(-1)}.`,
  );
}

// Before the accounts, so the command can run again if the connection is lost in the middle.
const storage = connectStorage();
for (const file of data.files) {
  const content = await decrypter.decrypt(await backups.read(fileKey(file)));
  const { error } = await storage
    .from(file.bucket)
    .upload(file.name, content, { contentType: file.type, upsert: true });
  if (error) throw new Error(`Could not restore ${fileKey(file)}`, { cause: error });
}
console.log(`Restored ${data.files.length} files.`);

const database = await connect(env("SUPABASE_DB_URL"));
try {
  await database.query("begin");
  // The migrations add the first services and opening days, which are in the backup too.
  const tables = Object.keys(data.rows).filter((table) => table.startsWith("public."));
  await database.query(`truncate ${tables.join(", ")} cascade`);
  // The triggers already ran when the data was new. This also allows any order.
  await database.query("set local session_replication_role = replica");
  // These lines are only for psql.
  await database.query(data.sql.replace(/^\\(un)?restrict .*$/gm, ""));
  for (const [table, expected] of Object.entries(data.rows)) {
    const { rows } = await database.query<{ rows: number }>(
      `select count(*)::integer as rows from ${table}`,
    );
    if (rows[0]!.rows !== expected) throw new Error(`${table} is not complete`);
  }
  await database.query("commit");
} finally {
  // Without the commit, nothing changes.
  await database.end();
}
console.log(`Restored the database of ${name}, with every row.`);
