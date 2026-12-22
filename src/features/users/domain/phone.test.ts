import { describe, expect, it } from "vitest";
import { parsePhone } from "./phone";

describe("parsePhone", () => {
  it.each([
    "11 2345-6789",
    "011 15 2345-6789",
    "+54 9 11 2345-6789",
    "+54 11 2345-6789",
  ])("normalizes %s to one mobile number", (input) => {
    expect(parsePhone(input)?.e164).toBe("+5491123456789");
  });

  it("keeps a foreign number that has its prefix", () => {
    expect(parsePhone("+598 94 231 234")?.e164).toBe("+59894231234");
  });

  it("shows the number in a readable format", () => {
    expect(parsePhone("1123456789")?.display).toBe("+54 9 11 2345 6789");
  });

  it.each(["", "abc", "12345", "11 2345-678", "11 2345-67890", "+54", "15 2345-6789"])(
    "rejects %j",
    (input) => {
      expect(parsePhone(input)).toBeNull();
    },
  );
});
