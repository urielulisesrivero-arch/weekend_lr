import { describe, expect, it } from "vitest";
import { codeSchema } from "./confirmation";

describe("codeSchema", () => {
  it.each(["123456", " 123456 ", "123 456"])("accepts %j", (code) => {
    expect(codeSchema.parse(code)).toBe("123456");
  });

  it("keeps the zeros at the start", () => {
    expect(codeSchema.parse("001234")).toBe("001234");
  });

  it.each(["", "12345", "1234567", "12345a", "１２３４５６"])("rejects %j", (code) => {
    expect(codeSchema.safeParse(code).success).toBe(false);
  });
});
