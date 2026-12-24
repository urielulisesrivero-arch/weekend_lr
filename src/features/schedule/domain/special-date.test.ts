import { expect, it } from "vitest";
import { shopToday } from "./closed-date";
import { specialDateSchema } from "./special-date";

const valid = {
  special_on: shopToday(),
  first_opens: "10:00",
  first_closes: "13:00",
  second_opens: "",
  second_closes: "",
};
const errorsOf = (changes: Partial<typeof valid>) => {
  const parsed = specialDateSchema.safeParse({ ...valid, ...changes });
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path[0]);
};

it("accepts one or two shifts, from today on", () => {
  expect(specialDateSchema.parse(valid)).toEqual({
    ...valid,
    second_opens: null,
    second_closes: null,
  });
  expect(errorsOf({ second_opens: "17:00", second_closes: "20:00" })).toEqual([]);
});

it.each([
  ["special_on", { special_on: "" }],
  ["special_on", { special_on: "2020-01-05" }],
  ["first_opens", { first_opens: "", first_closes: "" }],
  ["first_closes", { first_closes: "" }],
  ["first_closes", { first_closes: "09:00" }],
  ["second_opens", { second_opens: "12:00", second_closes: "20:00" }],
])("refuses a wrong %s", (field, changes) => {
  expect(errorsOf(changes)).toContain(field);
});
