import { expect, it } from "vitest";
import { checkReceipt, isReceiptDeleted, receiptErrorMessage, receiptPath } from "./receipt";

const LIMIT = 5 * 1024 * 1024;

it.each(["image/jpeg", "image/png", "image/webp", "application/pdf"])("accepts %s", (type) => {
  expect(checkReceipt({ type, size: LIMIT })).toBeNull();
});

it("refuses other kinds of files, empty files, and files over 5 MB", () => {
  expect(checkReceipt({ type: "text/html", size: 10 })).toContain("imagen o un PDF");
  expect(checkReceipt({ type: "application/pdf", size: 0 })).toContain("vacío");
  expect(checkReceipt({ type: "application/pdf", size: LIMIT + 1 })).toContain("5 MB");
});

it("saves each receipt in the customer's folder, under a new name", () => {
  const path = receiptPath("user-id", "application/pdf");
  expect(path).toMatch(/^user-id\/[0-9a-f-]{36}\.pdf$/);
  expect(receiptPath("user-id", "application/pdf")).not.toBe(path);
});

it.each([
  ["cancelled", "2026-12-22T11:59:00Z", true],
  ["rejected", "2026-12-22T11:59:00Z", true],
  ["cancelled", "2026-12-22T12:01:00Z", false],
  ["confirmed", "2026-01-01T12:00:00Z", false],
  ["no_show", "2026-01-01T12:00:00Z", false],
  ["cancelled", null, false],
])("knows if the receipt of a %s booking, changed at %s, is gone: %s", (status, at, gone) => {
  const now = Date.parse("2026-12-29T12:00:00Z");
  expect(isReceiptDeleted({ status, reviewed_at: at }, now)).toBe(gone);
});

it("says what to do after too many receipts, and after any other problem", () => {
  expect(receiptErrorMessage({ message: "database error, code: WR001" })).toContain("mañana");
  expect(receiptErrorMessage({ message: "database error, code: WR002" })).toContain(
    "Si ya transferiste, escríbenos",
  );
  expect(receiptErrorMessage({ message: "Failed to fetch" })).toContain("Intenta de nuevo");
});
