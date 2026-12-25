import { expect, it } from "vitest";
import { readTheme } from "./theme";

it("reads a chosen mode, and follows the device for anything else", () => {
  expect(readTheme("light")).toBe("light");
  expect(readTheme("dark")).toBe("dark");
  expect(readTheme(undefined)).toBeUndefined();
  expect(readTheme("blue")).toBeUndefined();
});
