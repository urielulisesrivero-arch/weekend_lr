import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { dataKey, DAYS_KEPT_ON_DISK, finishedBackups, indexKey, unfinishedKeys } from "./layout.ts";
import { env } from "./services.ts";
import { deleteOld, openFolder, openRepository, readIndex } from "./stores.ts";

// Copies the last backup to a disk, still encrypted. It needs neither Docker nor the private key.

const folder = env("BACKUP_FOLDER");
const disk = await openFolder(folder);
// They could be from a backup that is not the last one anymore, so nothing would replace them.
for (const key of unfinishedKeys(await disk.list())) await disk.remove(key);
const repository = await openRepository();

const name = finishedBackups(await repository.list()).at(-1);
if (!name) throw new Error("There are no backups in the repository");

const saved = new Set(await disk.list());
const { files } = await readIndex(repository, name);
const missing = [...files, dataKey(name), indexKey(name)].filter((key) => !saved.has(key));
// The index goes last, so a backup that stops in the middle does not count.
for (const key of missing) await disk.write(key, await repository.read(key));
await deleteOld(disk, new Date(), DAYS_KEPT_ON_DISK);
console.log(`The backup ${name} is on the disk, with its ${files.length} files.`);

// What restores it, in case GitHub does not work that day.
const git = (...options: string[]) => promisify(execFile)("git", options);
await git("fetch", "--quiet", "origin", "main");
await git("archive", "--format=zip", `--output=${join(folder, "code.zip")}`, "FETCH_HEAD");
console.log("The code of the site is there too, in code.zip.");
