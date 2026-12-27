import { expect, it } from "vitest";
import {
  backupName,
  databaseKey,
  fileKey,
  finishedBackups,
  manifestKey,
  oldBackupKeys,
  unneededFileKeys,
} from "./layout.ts";

const first = backupName(new Date("2026-12-27T07:23:11.120Z"));
const second = backupName(new Date("2026-12-27T15:00:00Z"));

it("only counts the backups that finished", () => {
  expect(first).toBe("2026-12-27T07-23-11Z");
  const keys = [databaseKey("2026-12-28T07-23-11Z"), manifestKey(second), manifestKey(first)];
  expect(finishedBackups(keys)).toEqual([first, second]);
});

it("deletes a backup in time for what the privacy page says", () => {
  const keys = [databaseKey(first), manifestKey(first)];
  expect(oldBackupKeys(keys, new Date("2027-01-22T07:23:00Z"))).toEqual([]);
  // The receipts of a customer can still be in the backup of two days later.
  expect(oldBackupKeys(keys, new Date("2027-01-23T05:00:00Z"))).toEqual(keys);
});

it("keeps a file while a backup has it", () => {
  const file = (name: string) => ({ bucket: "receipts", name, type: "application/pdf" });
  const manifest = (...names: string[]) => ({ migrations: [], rows: {}, files: names.map(file) });
  const keys = ["a", "b", "c"].map((name) => fileKey(file(name)));
  expect(unneededFileKeys(keys, [manifest("a"), manifest("a", "b")])).toEqual([fileKey(file("c"))]);
});
