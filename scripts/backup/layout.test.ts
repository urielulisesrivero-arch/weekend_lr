import { expect, it } from "vitest";
import {
  databaseKey,
  fileKey,
  finishedDays,
  manifestKey,
  oldDayKeys,
  unneededFileKeys,
} from "./layout.ts";

it("only counts the days that finished", () => {
  const keys = [
    databaseKey("2026-12-28"),
    manifestKey("2026-12-27"),
    databaseKey("2026-12-27"),
    manifestKey("2026-12-26"),
  ];
  expect(finishedDays(keys)).toEqual(["2026-12-26", "2026-12-27"]);
});

it("keeps the days for 30 days", () => {
  const keys = ["2026-11-30", "2026-11-29", "2026-12-30"].map(databaseKey);
  expect(oldDayKeys(keys, "2026-12-30")).toEqual([databaseKey("2026-11-29")]);
});

it("keeps a file while a day has it", () => {
  const file = (name: string) => ({ bucket: "receipts", name, type: "application/pdf" });
  const manifest = (...names: string[]) => ({ migrations: [], rows: {}, files: names.map(file) });
  const keys = ["a", "b", "c"].map((name) => fileKey(file(name)));
  expect(unneededFileKeys(keys, [manifest("a"), manifest("a", "b")])).toEqual([fileKey(file("c"))]);
});
