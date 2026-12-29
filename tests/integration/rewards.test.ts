import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { discountedPrice } from "@/features/points/domain/reward";
import { createDatabase, type TestDatabase } from "./database";

const PRICE = 1_500_000;
const REWARDS = [
  { points: 400, discount_percent: 20 },
  { points: 600, discount_percent: 40 },
  { points: 800, discount_percent: 60 },
  { points: 1000, discount_percent: 80 },
];

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  await db.query(
    `update public.opening_days set open = true, first_opens = '00:00', first_closes = '24:00',
     second_opens = null, second_closes = null`,
  );
  const [row] = await db.query<{ id: string }>(
    "select id from public.services where name = 'Corte'",
  );
  service = row!.id;
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

/** The next date on this weekday, at least two days from now. */
function next(weekday: number) {
  const date = new Date(Date.now() + 2 * 86_400_000);
  date.setUTCDate(date.getUTCDate() + ((weekday - date.getUTCDay() + 7) % 7));
  return date.toISOString().slice(0, 10);
}
const TUESDAY = next(2);
const THURSDAY = next(4);

async function givePoints(points: number) {
  await db.query(
    `with booking as (
       insert into public.bookings
         (customer_id, service_id, booking_date, status, price_cents, points, receipt_path)
       values ($1, $2, '2026-01-06', 'confirmed', 1, $3, $4) returning id
     )
     insert into public.point_movements (customer_id, kind, points, booking_id)
     select $1, 'booking_earned', $3, id from booking`,
    [customer, service, points, `${customer}/${++receipts}.pdf`],
  );
}

async function redeem(points: number) {
  const [row] = await db.as<{ code: string }>(
    customer,
    "select public.redeem_reward(id, points, discount_percent) code from public.rewards where points = $1",
    [points],
  );
  return row!.code;
}

async function book(price: number, code: string | null = null, date = TUESDAY, user = customer) {
  const path = `${user}/${++receipts}.pdf`;
  await db.as(user, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    path,
  ]);
  const [row] = await db.as<{ id: string }>(
    user,
    "select public.create_booking($1, $2, $3, $4, $5) id",
    [service, date, path, price, code],
  );
  return row!.id;
}

const bookingRow = async (id: string) =>
  (await db.query("select price_cents, points from public.bookings where id = $1", [id]))[0];
const codeRow = async (code: string) =>
  (
    await db.query(
      "select status, booking_id, points, discount_percent from public.redemptions where code = $1",
      [code],
    )
  )[0];

describe("rewards", () => {
  it("start with the four values of the shop, and customers can read them", async () => {
    expect(
      await db.as(customer, "select points, discount_percent from public.rewards order by points"),
    ).toEqual(REWARDS);
  });

  it.each(REWARDS)("applies $discount_percent% for $points points", async (reward) => {
    await givePoints(reward.points);
    const code = await redeem(reward.points);
    const price = discountedPrice(PRICE, reward.discount_percent);
    const id = await book(price, code);
    expect(await bookingRow(id)).toMatchObject({ price_cents: price });
    expect(await codeRow(code)).toEqual({ ...reward, status: "used", booking_id: id });
  });

  it("cannot be redeemed without enough points", async () => {
    await givePoints(399);
    await expect(redeem(400)).rejects.toThrow("not_enough_points");
  });

  it("cannot be redeemed by a deactivated customer", async () => {
    await givePoints(400);
    await db.as(admin, "select public.set_user_active($1, false)", [customer]);
    await expect(redeem(400)).rejects.toThrow("not_allowed");
  });

  it("can only be changed by an admin, and codes keep the discount they had", async () => {
    await givePoints(400);
    const code = await redeem(400);
    const change = (user: string, percent: number) =>
      db.as(
        user,
        "update public.rewards set discount_percent = $1 where points = 400 returning points",
        [percent],
      );
    expect(await change(customer, 90)).toEqual([]);
    expect(await change(admin, 25)).toEqual([{ points: 400 }]);
    expect(await codeRow(code)).toMatchObject({ discount_percent: 20 });
    await change(admin, 20);
  });

  it("cannot be redeemed with values that an admin already changed", async () => {
    await givePoints(400);
    for (const [points, percent] of [
      [400, 30],
      [1, 20],
      [null, null],
    ]) {
      await expect(
        db.as(
          customer,
          "select public.redeem_reward((select id from public.rewards where points = 400), $1, $2)",
          [points, percent],
        ),
      ).rejects.toThrow("reward_changed");
    }
  });

  it.each([0, 100])("cannot discount %i%", async (percent) => {
    await expect(
      db.as(admin, "update public.rewards set discount_percent = $1", [percent]),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("booking with a code", () => {
  it("returns the points when the booking is rejected", async () => {
    await givePoints(400);
    const code = await redeem(400);
    const id = await book(1_200_000, code);
    await db.as(admin, "select public.set_booking_status($1, 'rejected')", [id]);
    expect(await codeRow(code)).toMatchObject({ status: "refunded" });
    await expect(book(1_200_000, code)).rejects.toThrow("code_not_available");
    await expect(redeem(400)).resolves.toMatch(/^[A-Z0-9]{5}$/);
  });

  it("accepts the codes from before, which had any letter and number", async () => {
    await db.query(
      `insert into public.redemptions (customer_id, code, points, discount_percent)
       values ($1, 'O0I1B', 400, 20)`,
      [customer],
    );
    await book(1_200_000, "O0I1B");
    expect(await codeRow("O0I1B")).toMatchObject({ status: "used" });
  });

  it("uses each code once", async () => {
    await givePoints(400);
    const code = await redeem(400);
    await book(1_200_000, code);
    await expect(book(1_200_000, code)).rejects.toThrow("code_not_available");
    await expect(db.as(admin, "select public.use_redemption($1)", [code])).rejects.toThrow(
      "redemption_not_active",
    );
  });

  it("does not accept the code of another customer", async () => {
    await givePoints(400);
    const code = await redeem(400);
    const other = await db.createUser();
    await expect(book(1_200_000, code, TUESDAY, other)).rejects.toThrow("code_not_available");
    expect(await codeRow(code)).toMatchObject({ status: "active", booking_id: null });
  });

  it("keeps the code when the price does not match the discount", async () => {
    await givePoints(400);
    const code = await redeem(400);
    await expect(book(PRICE, code)).rejects.toThrow("price_changed");
    await expect(book(1_200_000)).rejects.toThrow("price_changed");
    expect(await codeRow(code)).toMatchObject({ status: "active" });
  });

  it("calculates the same price as the page", async () => {
    for (const price of [100, 300, 1_000_100, 1_234_500, 1_700_000, 1_000_000_000]) {
      for (const percent of [1, 15, 20, 33, 40, 50, 60, 80, 99]) {
        const [row] = await db.query("select private.discounted_price($1, $2) price", [
          price,
          percent,
        ]);
        expect(row, `${price} ${percent}`).toEqual({ price: discountedPrice(price, percent) });
      }
    }
  });
});

describe("double points", () => {
  it("depend on the day of the booking", async () => {
    expect(await bookingRow(await book(PRICE, null, THURSDAY))).toMatchObject({ points: 200 });
    for (const weekday of [0, 1, 2, 3, 5, 6]) {
      // Nobody can have this many pending bookings.
      const id = await book(PRICE, null, next(weekday), await db.createUser());
      expect(await bookingRow(id), `${weekday}`).toMatchObject({ points: 100 });
    }
  });

  it("are given when the booking is confirmed", async () => {
    const id = await book(PRICE, null, THURSDAY);
    await db.as(admin, "select public.set_booking_status($1, 'confirmed')", [id]);
    expect(
      await db.as(customer, "select points from public.points_balances where customer_id = $1", [
        customer,
      ]),
    ).toEqual([{ points: 200 }]);
  });
});
