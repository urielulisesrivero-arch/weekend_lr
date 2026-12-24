import { expect, it } from "vitest";
import { closedDateSchema, formatDate, shopToday } from "./closed-date";

it("uses the date of the shop, not the date of the server", () => {
  expect(shopToday(new Date("2027-01-01T02:59:00Z"))).toBe("2026-12-31");
  expect(shopToday(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01-01");
});

it("shows the day first", () => {
  expect(formatDate("2027-01-09")).toBe("09/01/2027");
});

it("accepts today and refuses past or missing dates", () => {
  const parse = (closed_on: string) => closedDateSchema.safeParse({ closed_on, reason: "" });
  expect(parse(shopToday()).success).toBe(true);
  expect(parse("2020-01-01").success).toBe(false);
  expect(parse("").success).toBe(false);
});
