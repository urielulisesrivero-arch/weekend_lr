import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  const [row] = await db.query<{ id: string }>(
    "select id from public.services where name = 'Corte'",
  );
  service = row!.id;
  // Open every day, so the tests do not depend on the day when they run.
  await db.query(
    `update public.opening_days set open = true, first_opens = '10:30', first_closes = '22:00',
       second_opens = null, second_closes = null`,
  );
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

/** The date of a day counted from today in the shop. */
async function day(days: number) {
  const [row] = await db.query<{ date: string }>(
    "select (private.shop_now()::date + $1::integer)::text date",
    [days],
  );
  return row!.date;
}

const isThursday = (date: string) => new Date(date).getUTCDay() === 4;

/** A coming date, on a Thursday or on another day. */
async function next(thursday: boolean) {
  for (let days = 1; ; days++) {
    const date = await day(days);
    if (isThursday(date) === thursday) return date;
  }
}

/** Adds a pending booking of 100 points, or 200 on Thursdays. */
async function book(date: string, columns: Record<string, unknown> = {}) {
  const values = {
    customer_id: customer,
    service_id: service,
    booking_date: date,
    price_cents: 1500000,
    points: isThursday(date) ? 200 : 100,
    receipt_path: `${customer}/${++receipts}.pdf`,
    ...columns,
  };
  const names = Object.keys(values);
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings (${names.join()})
     values (${names.map((_, index) => `$${index + 1}`).join()}) returning id`,
    Object.values(values),
  );
  return row!.id;
}

const reschedule = (id: string, date: string | null, user = admin) =>
  db.as<{ from: string }>(user, `select public.reschedule_booking($1, $2)::text "from"`, [
    id,
    date,
  ]);

async function read(id: string) {
  const [row] = await db.query<Record<string, unknown>>(
    `select booking_date::text date, status, points, price_cents, moves, reviewed_by
     from public.bookings where id = $1`,
    [id],
  );
  return row!;
}

async function balance() {
  const [row] = await db.query<{ points: number }>(
    "select points from public.points_balances where customer_id = $1",
    [customer],
  );
  return row?.points ?? 0;
}

it.each([0, -1, -20])(
  "confirms a booking of %i days from today, and passes it to another",
  async (days) => {
    const [from, to] = [await day(days), await next(false)];
    const id = await book(from);
    expect(await reschedule(id, to)).toEqual([{ from }]);
    expect(await read(id)).toEqual({
      date: to,
      status: "confirmed",
      points: 100,
      price_cents: 1500000,
      moves: 0,
      reviewed_by: admin,
    });
    expect(await balance()).toBe(100);
    expect(
      await db.query("select 1 from public.balance_movements where booking_id = $1", [id]),
    ).toEqual([]);
    // The customer can still change it.
    await db.as(customer, "select public.move_booking($1, $2)", [id, await next(true)]);
    expect(await balance()).toBe(200);
  },
);

it("gives the points and the mission of the new day only", async () => {
  const [mission] = await db.query<{ id: string }>(
    `insert into public.missions (name, goal, points, period, active)
     values ('Una al mes', 1, 30, 'month', true) returning id`,
  );
  const thursday = await next(true);
  await reschedule(await book(await day(-40)), thursday);
  expect(
    await db.query("select period_start::text from public.mission_awards where customer_id = $1", [
      customer,
    ]),
  ).toEqual([{ period_start: `${thursday.slice(0, 7)}-01` }]);
  expect(await balance()).toBe(230);
  await db.query("update public.missions set active = false where id = $1", [mission!.id]);
});

it("keeps the price of the birthday discount on any day", async () => {
  const id = await book(await day(-1), { birthday_year: 2020, points: 0, price_cents: 750000 });
  await reschedule(id, await next(true));
  expect(await read(id)).toMatchObject({ price_cents: 750000, points: 0, status: "confirmed" });
});

it("does not give back what was paid with the balance", async () => {
  const id = await book(await day(-1), { paid_with_balance: true, receipt_path: null });
  await reschedule(id, await next(false));
  expect(
    await db.query("select 1 from public.balance_movements where booking_id = $1", [id]),
  ).toEqual([]);
});

it("is only for the pending bookings whose day came, without the ones to pay at the shop", async () => {
  const to = await day(5);
  await expect(reschedule(await book(await day(1)), to)).rejects.toThrow("day_to_come");
  const unpaid = await book(await day(-1), { pay_at_shop: true, receipt_path: null });
  await expect(reschedule(unpaid, to)).rejects.toThrow("invalid_status_change");
  const id = await book(await day(-1));
  await reschedule(id, to);
  await expect(reschedule(id, await day(6))).rejects.toThrow("invalid_status_change");
  await expect(reschedule(service, to)).rejects.toThrow("booking_not_found");
});

it("needs an open day of the calendar, and changes nothing without one", async () => {
  const id = await book(await day(0));
  const closed = await day(6);
  await db.query("insert into public.closed_dates (closed_on) values ($1)", [closed]);
  for (const [date, message] of [
    [closed, "day_closed"],
    [await day(0), "same_day"],
    [await day(-1), "booking_in_the_past"],
    [null, "booking_in_the_past"],
    [await day(30), "booking_too_far"],
  ] as const) {
    await expect(reschedule(id, date), message).rejects.toThrow(message);
  }
  await db.query("delete from public.closed_dates where closed_on = $1", [closed]);
  expect(await read(id)).toMatchObject({ status: "pending", date: await day(0) });
});

it("is only for the admins", async () => {
  const id = await book(await day(-1));
  await expect(reschedule(id, await day(2), customer)).rejects.toThrow("not_allowed");
});
