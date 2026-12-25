import { expect, it } from "vitest";
import { CODE_CHANGES, codeErrorMessage, parseCode } from "./code";

it.each(["AB12C", "ab12c", " Ab12C ", "ab 12c"])("reads the code %j", (value) => {
  expect(parseCode(value)).toBe("AB12C");
});

it.each(["", "AB12", "AB12CD", "AB-2C", "ÑB12C", undefined, ["AB12C"]])(
  "rejects the code %j",
  (value) => {
    expect(parseCode(value)).toBeNull();
  },
);

it.each([
  ["redemption_not_active", "Ese código ya se había usado o anulado"],
  ["anything else", "No pudimos cambiar el código"],
])("explains %s", (message, text) => {
  expect(codeErrorMessage({ message })).toContain(text);
});

it("warns before each change", () => {
  for (const change of Object.values(CODE_CHANGES)) {
    expect(change.warning).toContain("No se puede deshacer.");
  }
});
