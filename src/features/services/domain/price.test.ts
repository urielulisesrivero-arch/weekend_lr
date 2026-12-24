import { describe, expect, it } from "vitest";
import { formatPesos, parsePesos } from "./price";

describe("parsePesos", () => {
  it.each(["15000", "15.000", "$15.000", " $ 15.000 "])("reads %j as fifteen thousand", (text) => {
    expect(parsePesos(text)).toBe(1_500_000);
  });

  it.each(["", "abc", "-100", "15.5", "15.00", "15,50", "1.5000", "1e5"])(
    "refuses %j instead of guessing",
    (text) => {
      expect(parsePesos(text)).toBeNull();
    },
  );
});

it("shows prices that can be read back", () => {
  expect(formatPesos(1_500_000)).toBe("15.000");
  expect(parsePesos(formatPesos(123_456_700))).toBe(123_456_700);
});
