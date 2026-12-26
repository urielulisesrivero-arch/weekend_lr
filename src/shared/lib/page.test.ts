import { expect, it } from "vitest";
import { parsePage } from "./page";

it("opens the first page when the number is not valid", () => {
  expect(parsePage("12")).toBe(12);
  for (const value of [undefined, "0", "-1", "1.5", "99999", ["2"]]) {
    expect(parsePage(value)).toBe(1);
  }
});
