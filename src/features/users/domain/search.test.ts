import { expect, it } from "vitest";
import { parseSearch, searchWords } from "./search";

it("reads the search from the URL", () => {
  expect(parseSearch("  Ana Muñoz ")).toBe("Ana Muñoz");
  expect(parseSearch("a".repeat(200))).toHaveLength(100);
  for (const value of [undefined, "  ", ["ana", "luz"]]) expect(parseSearch(value)).toBe("");
});

it.each([
  ["", []],
  ["Ana   Muñoz", ["Ana", "Muñoz"]],
  ["ana@example.com", ["ana@example.com"]],
  ["ana 2345", ["ana", "2345"]],
  // However the phone is written, it is stored in one way.
  ["11 2345-6789", ["+5491123456789"]],
  ["(011) 15 2345-6789", ["+5491123456789"]],
  ["+54 9 11 2345 6789", ["+5491123456789"]],
  ["2345-6789", ["23456789"]],
  ["011 2345", ["112345"]],
  ["0", ["0"]],
  ["-", ["-"]],
])("searches %j as %j", (search, words) => {
  expect(searchWords(search)).toEqual(words);
});
