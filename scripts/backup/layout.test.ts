import { expect, it } from "vitest";
import {
  backupName,
  dataKey,
  DAYS_KEPT,
  fileKey,
  finishedBackups,
  hasBackupOf,
  indexKey,
  oldBackupKeys,
  partKey,
  unfinishedKeys,
  unneededFileKeys,
} from "./layout.ts";

const first = backupName(new Date("2026-12-27T07:23:11.120Z"));
const second = backupName(new Date("2026-12-27T15:00:00Z"));

it("only counts the backups that finished", () => {
  expect(first).toBe("2026-12-27T07-23-11Z");
  const keys = [dataKey("2026-12-28T07-23-11Z"), indexKey(second), indexKey(first)];
  expect(finishedBackups(keys)).toEqual([first, second]);
});

it("knows whether the day already has a backup that finished", () => {
  const today = new Date("2026-12-28T11:41:00Z");
  expect(hasBackupOf([], today)).toBe(false);
  expect(hasBackupOf([dataKey(second), indexKey(second)], today)).toBe(false);
  // It stopped in the middle, so the next one of the day has to try again.
  expect(hasBackupOf([dataKey("2026-12-28T07-23-11Z")], today)).toBe(false);
  expect(hasBackupOf([indexKey("2026-12-28T07-23-11Z")], today)).toBe(true);
});

it("deletes a backup in time for what the privacy page says", () => {
  const keys = [dataKey(first), indexKey(first)];
  expect(oldBackupKeys(keys, new Date("2027-01-22T07:23:00Z"), DAYS_KEPT)).toEqual([]);
  // The receipts of a customer can still be in the backup of two days later.
  expect(oldBackupKeys(keys, new Date("2027-01-23T05:00:00Z"), DAYS_KEPT)).toEqual(keys);
});

it("keeps a file while a backup has it", () => {
  const [a, b, c] = ["a", "b", "c"].map((name) => fileKey({ bucket: "receipts", name }));
  const indexes = [{ files: [a!] }, { files: [a!, b!] }];
  expect(unneededFileKeys([a!, b!, c!, "other.json"], indexes)).toEqual([c]);
});

it("does not show whose a file is", () => {
  const key = fileKey({ bucket: "receipts", name: "customer/receipt.pdf" });
  expect(key).toMatch(/^[\da-f]{64}\.file\.age$/);
});

it("finds what a copy that stopped left, and nothing else", () => {
  const keys = [dataKey(first), indexKey(first), fileKey({ bucket: "news", name: "a" })];
  const others = ["movie.part", "code.zip", ...keys];
  expect(unfinishedKeys([...others, ...keys.map(partKey)])).toEqual(keys.map(partKey));
});
