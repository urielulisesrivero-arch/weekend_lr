import { describe, expect, it } from "vitest";
import {
  describeHours,
  formatLongDay,
  fromMonday,
  openingDaySchema,
  type OpeningDay,
} from "./opening-day";

const split = {
  open: "on",
  first_opens: "10:30",
  first_closes: "13:30",
  second_opens: "17:00",
  second_closes: "22:00",
};
const empty = { first_opens: "", first_closes: "", second_opens: "", second_closes: "" };

describe("openingDaySchema", () => {
  it("accepts one or two time ranges", () => {
    expect(openingDaySchema.parse(split)).toEqual({ ...split, open: true });
    expect(openingDaySchema.parse({ ...split, second_opens: "", second_closes: "" })).toEqual({
      ...split,
      open: true,
      second_opens: null,
      second_closes: null,
    });
  });

  it("accepts a closed day with or without hours", () => {
    expect(openingDaySchema.safeParse({ ...empty, open: "" }).success).toBe(true);
    expect(openingDaySchema.safeParse({ ...split, open: "" }).success).toBe(true);
  });

  it.each([
    ["an open day without hours", { ...split, ...empty }, "first_opens"],
    ["a missing closing time", { ...split, first_closes: "" }, "first_closes"],
    ["closing before opening", { ...split, first_closes: "09:00" }, "first_closes"],
    ["an unfinished second range", { ...split, second_closes: "" }, "second_closes"],
    ["overlapping ranges", { ...split, second_opens: "13:00" }, "second_opens"],
    ["a second range that ends early", { ...split, second_closes: "16:00" }, "second_closes"],
    ["an impossible time", { ...split, first_opens: "25:00" }, "first_opens"],
  ])("rejects %s", (_case, value, field) => {
    const result = openingDaySchema.safeParse(value);
    expect(result.error?.issues.map((issue) => issue.path[0])).toContain(field);
  });
});

describe("showing the week", () => {
  const day = (weekday: number, changes: Partial<OpeningDay> = {}): OpeningDay => ({
    weekday,
    open: true,
    first_opens: "16:00:00",
    first_closes: "22:00:00",
    second_opens: null,
    second_closes: null,
    ...changes,
  });

  it("describes the hours", () => {
    expect(describeHours(day(6))).toBe("16:00 a 22:00");
    expect(describeHours(day(1, { open: false }))).toBe("Cerrado");
    expect(
      describeHours(
        day(2, {
          first_opens: "10:30:00",
          first_closes: "13:30:00",
          second_opens: "17:00:00",
          second_closes: "22:00:00",
        }),
      ),
    ).toBe("10:30 a 13:30 y 17:00 a 22:00");
  });

  it("starts on Monday and ends on Sunday", () => {
    const week = [0, 1, 2, 3, 4, 5, 6].map((weekday) => day(weekday));
    expect(fromMonday(week).map((item) => item.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });
});

describe("formatLongDay", () => {
  it("writes the day as people say it, without moving it between time zones", () => {
    expect(formatLongDay("2026-12-24")).toBe("Jueves 24 de diciembre");
    expect(formatLongDay("2027-01-01")).toBe("Viernes 1 de enero");
  });
});
