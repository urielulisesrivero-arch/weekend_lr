import { describe, expect, it } from "vitest";
import { serviceSchema } from "./service";

const valid = { name: " Teñido ", price: "20.000", points: "150" };

describe("serviceSchema", () => {
  it("normalizes valid data", () => {
    expect(serviceSchema.parse(valid)).toEqual({ name: "Teñido", price: 2_000_000, points: 150 });
  });

  it.each([
    ["name", "  "],
    ["price", "0"],
    ["price", "gratis"],
    ["price", "99999999999"],
    ["points", ""],
    ["points", "-1"],
    ["points", "1.5"],
  ])("rejects %s with value %j", (field, value) => {
    const result = serviceSchema.safeParse({ ...valid, [field]: value });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });
});
