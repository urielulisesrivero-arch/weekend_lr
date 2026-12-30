import { expect, it } from "vitest";
import { BIRTHDAY, balanceReminder, visitErrorMessage, visitSchema, visitTotal } from "./visit";

const cut = { price_cents: 1_500_000, points: 100 };
const reward = { id: "c632867b-1e5e-4149-a346-fc8ff75c07be", points: 400, discount_percent: 20 };
const WEDNESDAY = "2026-12-30";
const THURSDAY = "2026-12-31";

it("works out the price and the points like a booking", () => {
  expect(visitTotal(cut, null, WEDNESDAY)).toEqual({ price_cents: 1_500_000, points: 100 });
  expect(visitTotal(cut, null, THURSDAY).points).toBe(200);
  expect(visitTotal(cut, reward, WEDNESDAY)).toEqual({ price_cents: 1_200_000, points: 100 });
  expect(visitTotal(cut, BIRTHDAY, THURSDAY)).toEqual({ price_cents: 750_000, points: 0 });
});

it("reads a visit with and without a reward", () => {
  const visit = {
    service_id: reward.id,
    price_cents: "1200000",
    birthday: "false",
    reward_id: "",
    reward_points: "",
    reward_percent: "",
  };
  expect(visitSchema.parse(visit)).toMatchObject({ birthday: false, reward_id: null });
  expect(
    visitSchema.parse({
      ...visit,
      reward_id: reward.id,
      reward_points: "400",
      reward_percent: "20",
    }),
  ).toMatchObject({ reward_id: reward.id, reward_points: 400, reward_percent: 20 });
  expect(visitSchema.safeParse({ ...visit, service_id: "" }).success).toBe(false);
});

it("explains why the database refused", () => {
  expect(visitErrorMessage({ message: "not_enough_points" })).toContain("No le alcanzan");
  expect(visitErrorMessage({ message: "x" })).toContain("Intenta de nuevo");
});

it("reminds of the money in favor and the debts", () => {
  expect(balanceReminder(0)).toBeNull();
  expect(balanceReminder(500_000)).toBe(
    "Tiene $5.000 a favor. Si los usa, réstalos después en “Agregar una nota”.",
  );
  expect(balanceReminder(-500_000)).toBe(
    "Debe $5.000. Si los paga ahora, súmalos después en “Agregar una nota”.",
  );
});
