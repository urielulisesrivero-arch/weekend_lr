/**
 * How many days a backup is kept. The privacy page promises that deleted data is gone in 30 days.
 * This leaves time for the receipts, which are deleted up to two days later, and for a late backup.
 */
export const DAYS_KEPT = 26;

export type StoredFile = { bucket: string; name: string; type: string };

/** What a backup has, to check it when it is restored. It is not encrypted, and has no names. */
export type Manifest = {
  /** The migrations that the database had. */
  migrations: string[];
  /** How many rows each table had. */
  rows: Record<string, number>;
  files: StoredFile[];
};

/** Each backup has its own name, like 2026-12-28T07-23-11Z, so it never replaces another one. */
export const backupName = (date: Date) =>
  date.toISOString().replace(/\.\d+/, "").replaceAll(":", "-");
export const databaseKey = (backup: string) => `backups/${backup}/database.sql.age`;
export const manifestKey = (backup: string) => `backups/${backup}/manifest.json`;
/** Files never change, so all the backups share one copy. */
export const fileKey = ({ bucket, name }: Pick<StoredFile, "bucket" | "name">) =>
  `files/${bucket}/${name}.age`;

/** The ones that finished, the oldest first. The manifest is the last thing that is saved. */
export function finishedBackups(keys: string[]) {
  return keys.flatMap((key) => /^backups\/([^/]+)\/manifest\.json$/.exec(key)?.[1] ?? []).sort();
}

/** What to delete from the backups that are too old. */
export function oldBackupKeys(keys: string[], now: Date) {
  const first = new Date(now.getTime() - DAYS_KEPT * 86_400_000).toISOString().slice(0, 10);
  return keys.filter((key) => (key.split("/")[1] ?? "") < first);
}

/** The files that no backup needs. */
export function unneededFileKeys(keys: string[], manifests: Manifest[]) {
  const needed = new Set(manifests.flatMap((manifest) => manifest.files.map(fileKey)));
  return keys.filter((key) => !needed.has(key));
}
