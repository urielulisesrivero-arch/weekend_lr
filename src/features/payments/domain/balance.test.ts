import { describe, expect, it } from "vitest";
import { describeBalance, describeMyBalance, describeRest, noteSchema } from "./balance";

const valid = { kind: "in_favor", amount: "5.000", note: " Pagó un corte y quiere solo la barba " };

describe("noteSchema", () => {
  it.each([
    ["in_favor", "5.000", 500_000],
    ["debt", "$2.000", -200_000],
    ["text", "", 0],
  ])("reads a note of kind %s", (kind, amount, amount_cents) => {
    expect(noteSchema.parse({ ...valid, kind, amount })).toEqual({
      note: "Pagó un corte y quiere solo la barba",
      amount_cents,
    });
  });

  it.each([
    ["kind", { kind: "" }],
    ["amount", { amount: "" }],
    ["amount", { amount: "0" }],
    ["amount", { amount: "-5.000" }],
    ["amount", { amount: "99999999999" }],
    ["amount", { kind: "text" }],
    ["note", { note: "  " }],
    ["note", { note: "x".repeat(501) }],
  ])("refuses the %s in %j", (field, change) => {
    const result = noteSchema.safeParse({ ...valid, ...change });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });
});

it.each([
  [500_000, "Tiene $5.000 a favor", "Tienes $5.000 a favor"],
  [-200_000, "Debe $2.000", "Debes $2.000"],
])("describes a balance of %i", (cents, admin, customer) => {
  expect(describeBalance(cents)).toBe(admin);
  expect(describeMyBalance(cents)).toContain(customer);
});

it.each([
  [1_500_000, "No tienes que transferir nada."],
  [1_000_000, "Te quedan $5.000 a favor."],
  [1_700_000, "Pagas los $2.000 que faltan en la barbería."],
])("explains what is left of $15.000 after paying %i cents", (price, text) => {
  expect(describeRest(1_500_000, price)).toContain(text);
});
