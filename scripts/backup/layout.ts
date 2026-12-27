/** How many days a backup is kept. The privacy page says it too. */
export const DAYS_KEPT = 30;

export type StoredFile = { bucket: string; name: string; type: string };

/** What a backup has, to check it when it is restored. It is not encrypted, and has no names. */
export type Manifest = {
  /** The migrations that the database had. */
  migrations: string[];
  /** How many rows each table had. */
  rows: Record<string, number>;
  files: StoredFile[];
};

export const databaseKey = (day: string) => `days/${day}/database.sql.age`;
export const manifestKey = (day: string) => `days/${day}/manifest.json`;
/** Files never change, so all the days share one copy. */
export const fileKey = ({ bucket, name }: Pick<StoredFile, "bucket" | "name">) =>
  `files/${bucket}/${name}.age`;

/** The days that finished, the oldest first. The manifest is the last thing that is saved. */
export function finishedDays(keys: string[]) {
  return keys.flatMap((key) => /^days\/([\d-]+)\/manifest\.json$/.exec(key)?.[1] ?? []).sort();
}

/** What to delete from the days that are too old. */
export function oldDayKeys(keys: string[], today: string) {
  const first = new Date(Date.parse(today) - DAYS_KEPT * 86_400_000).toISOString().slice(0, 10);
  return keys.filter((key) => (key.split("/")[1] ?? "") < first);
}

/** The files that no day needs. */
export function unneededFileKeys(keys: string[], manifests: Manifest[]) {
  const needed = new Set(manifests.flatMap((manifest) => manifest.files.map(fileKey)));
  return keys.filter((key) => !needed.has(key));
}
