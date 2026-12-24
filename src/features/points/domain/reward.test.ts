import { expect, it } from "vitest";
import { discountedPrice, rewardSchema } from "./reward";

it.each([
  [20, 1_200_000],
  [40, 900_000],
  [60, 600_000],
  [80, 300_000],
])("takes %i%% off the price", (percent, price) => {
  expect(discountedPrice(1_500_000, percent)).toBe(price);
});

it("rounds to whole pesos", () => {
  expect(discountedPrice(1_000_100, 33)).toBe(670_100);
});

it("reads the points and the discount", () => {
  expect(rewardSchema.parse({ points: " 400 ", discount_percent: "20" })).toEqual({
    points: 400,
    discount_percent: 20,
  });
});

it.each([
  ["points", "0"],
  ["points", "4.5"],
  ["points", "100000"],
  ["discount_percent", "0"],
  ["discount_percent", "100"],
  ["discount_percent", ""],
])("refuses %s with value %j", (field, value) => {
  const result = rewardSchema.safeParse({ points: "400", discount_percent: "20", [field]: value });
  expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
});
