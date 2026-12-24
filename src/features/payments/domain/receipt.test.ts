import { expect, it } from "vitest";
import { checkReceipt, receiptPath } from "./receipt";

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
