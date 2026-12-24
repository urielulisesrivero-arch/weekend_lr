import { describe, expect, it } from "vitest";
import { parseCvu } from "./cvu";

// Made-up numbers with correct check digits.
const CVU = "0000003100012345678907";

describe("parseCvu", () => {
  it.each([CVU, "00000031 00012345678907", " 0000003-1 0001234567890-7 "])("reads %j", (text) => {
    expect(parseCvu(text)).toBe(CVU);
  });

  it("refuses every single wrong digit", () => {
    for (let index = 0; index < CVU.length; index++) {
      const wrong = (Number(CVU[index]) + 1) % 10;
      expect(parseCvu(CVU.slice(0, index) + wrong + CVU.slice(index + 1)), `${index}`).toBeNull();
    }
  });

  it.each(["", "abc", CVU.slice(1), `${CVU}0`])("refuses %j", (text) => {
    expect(parseCvu(text)).toBeNull();
  });
});
