import { createHash } from "node:crypto";

/**
 * How many days a backup is kept in GitHub. The privacy page promises that deleted data is gone in
 * 30 days. This leaves time for the receipts, which are deleted up to two days later, and for a
 * late backup.
 */
export const DAYS_KEPT = 26;
/** Less on the disk, because it is only cleaned when someone connects it, which is once a week. */
export const DAYS_KEPT_ON_DISK = 14;

export type StoredFile = { bucket: string; name: string; type: string };

/** What is encrypted, apart from the files. */
export type Data = {
  /** The migrations that the database had. */
  migrations: string[];
  /** How many rows each table had, to check them when they are restored. */
  rows: Record<string, number>;
  files: StoredFile[];
  sql: string;
};

/** What anyone with the backups can read, so old ones can be deleted without the private key. */
export type Index = { files: string[] };

// All the names are flat, because a release of GitHub has no folders.

/** Each backup has its own name, like 2026-12-28T07-23-11Z, so it never replaces another one. */
export const backupName = (date: Date) =>
  date.toISOString().replace(/\.\d+/, "").replaceAll(":", "-");
export const dataKey = (backup: string) => `${backup}.data.age`;
export const indexKey = (backup: string) => `${backup}.json`;
/** Files never change, so all the backups share one copy. The real name has the customer in it. */
export const fileKey = ({ bucket, name }: Pick<StoredFile, "bucket" | "name">) =>
  `${createHash("sha256").update(`${bucket}/${name}`).digest("hex")}.file.age`;

const BACKUP_KEY = /^(\d{4}-\d\d-\d\dT[\d-]+Z)\.(?:data\.age|json)$/;
const FILE_KEY = /^[\da-f]{64}\.file\.age$/;

/** The ones that finished, the oldest first. The index is the last thing that is saved. */
export const finishedBackups = (keys: string[]) =>
  keys
    .filter((key) => key.endsWith(".json"))
    .flatMap((key) => BACKUP_KEY.exec(key)?.[1] ?? [])
    .sort();

/** Whether one finished on this day, in UTC like the names and the schedule. */
export const hasBackupOf = (keys: string[], day: Date) =>
  finishedBackups(keys).some((name) => name.startsWith(day.toISOString().slice(0, 10)));

/** What to delete from the backups that are too old. */
export function oldBackupKeys(keys: string[], now: Date, days: number) {
  const first = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
  return keys.filter((key) => {
    const name = BACKUP_KEY.exec(key)?.[1];
    return name !== undefined && name < first;
  });
}

/** The files that no backup needs. It ignores what is not from a backup. */
export function unneededFileKeys(keys: string[], indexes: Index[]) {
  const needed = new Set(indexes.flatMap((index) => index.files));
  return keys.filter((key) => FILE_KEY.test(key) && !needed.has(key));
}

/** The name that a file of a backup has on the disk while it is not complete. */
export const partKey = (key: string) => `${key}.part`;

/** What was left on the disk by a copy that stopped in the middle. */
export const unfinishedKeys = (keys: string[]) =>
  keys.filter((part) => {
    const key = part.replace(/\.part$/, "");
    return key !== part && (BACKUP_KEY.test(key) || FILE_KEY.test(key));
  });
