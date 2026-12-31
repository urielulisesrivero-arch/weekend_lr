import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_MOVES } from "@/features/bookings/domain/move";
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

/** A coming date from tomorrow on, on a Thursday or on another day. */
async function next(thursday: boolean, skip = 0) {
  const [row] = await db.query<{ date: string }>(
    `select date::text from (
       select private.shop_now()::date + days as date from generate_series(1, 29) days
     ) dates where (extract(isodow from date) = 4) = $1 order by date offset $2 limit 1`,
    [thursday, skip],
  );
  return row!.date;
}

/** Adds a pending booking of 100 points, or 200 on Thursdays. */
async function book(date: string, columns: Record<string, unknown> = {}) {
  const values = {
    customer_id: customer,
    service_id: service,
    booking_date: date,
    price_cents: 1500000,
    points: new Date(date).getUTCDay() === 4 ? 200 : 100,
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

const move = (id: string, date: string | null, user = customer) =>
  db.as<{ from: string }>(user, `select public.move_booking($1, $2)::text "from"`, [id, date]);
const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);

async function read(id: string) {
  const [row] = await db.query<Record<string, unknown>>(
    `select booking_date::text date, status, points, price_cents, receipt_path, moves, reminded_at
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

const movements = (kind: string) =>
  db.query<{ points: number }>(
    `select points from public.point_movements
     where customer_id = $1 and kind::text = $2 order by created_at`,
    [customer, kind],
  );

describe("a customer who changes the day", () => {
  it.each(["pending", "confirmed"])("keeps the payment of a %s booking", async (status) => {
    const [from, to] = [await next(false), await next(false, 1)];
    const id = await book(from);
    if (status === "confirmed") await setStatus(id, status);
    await db.query("update public.bookings set reminded_at = now() where id = $1", [id]);
    const before = await read(id);
    expect(await move(id, to)).toEqual([{ from }]);
    // The reminder is sent again, for the new day.
    expect(await read(id)).toEqual({ ...before, date: to, moves: 1, reminded_at: null });
    expect(await movements("booking_moved")).toEqual([]);
    expect(
      await db.query("select 1 from public.balance_movements where booking_id = $1", [id]),
    ).toEqual([]);
  });

  it("gets or loses the double points of Thursdays", async () => {
    const [thursday, other] = [await next(true), await next(false)];
    const id = await book(other);
    await setStatus(id, "confirmed");
    await move(id, thursday);
    expect(await read(id)).toMatchObject({ points: 200 });
    expect(await balance()).toBe(200);
    await move(id, other);
    expect(await read(id)).toMatchObject({ points: 100 });
    expect(await balance()).toBe(100);
    expect(await movements("booking_moved")).toEqual([{ points: 100 }, { points: -100 }]);
    // Cancelling takes back exactly what the booking gave.
    await db.as(customer, "select public.cancel_booking($1)", [id]);
    expect(await balance()).toBe(0);
  });

  it("gets the points of a pending booking only when it is confirmed", async () => {
    const id = await book(await next(false));
    await move(id, await next(true));
    expect(await balance()).toBe(0);
    await setStatus(id, "confirmed");
    expect(await balance()).toBe(200);
  });

  it("loses the codes that the remaining points do not cover", async () => {
    const id = await book(await next(true));
    await setStatus(id, "confirmed");
    await db.query("update public.rewards set points = 200 where discount_percent = 20");
    const [reward] = await db.query<{ id: string }>(
      "select id from public.rewards where discount_percent = 20",
    );
    await db.as(customer, "select public.redeem_reward($1, 200, 20)", [reward!.id]);
    await move(id, await next(false));
    expect(await balance()).toBe(100);
    expect(
      await db.query("select status from public.redemptions where customer_id = $1", [customer]),
    ).toEqual([{ status: "refunded" }]);
  });

  it("counts for the missions of the new month", async () => {
    // On some days of the longest months, all the days to book are in the same one.
    const [dates] = await db.query<{ from: string; to: string | null }>(
      `select (private.shop_now()::date + 1)::text "from", min(date)::text "to" from (
         select private.shop_now()::date + days as date from generate_series(1, 29) days
       ) d where date_trunc('month', date) <> date_trunc('month', private.shop_now()::date + 1)`,
    );
    if (!dates!.to) return;
    const [mission] = await db.query<{ id: string }>(
      `insert into public.missions (name, goal, points, period, active)
       values ('Una al mes', 1, 30, 'month', true) returning id`,
    );
    const id = await book(dates!.from);
    await setStatus(id, "confirmed");
    await move(id, dates!.to);
    const awards = await db.query(
      `select period_start::text, reversed_at is null as active from public.mission_awards
       where customer_id = $1 order by period_start`,
      [customer],
    );
    expect(awards).toEqual([
      { period_start: `${dates!.from.slice(0, 7)}-01`, active: false },
      { period_start: `${dates!.to.slice(0, 7)}-01`, active: true },
    ]);
    expect(await balance()).toBe(((await read(id)).points as number) + 30);
    await db.query("update public.missions set active = false where id = $1", [mission!.id]);
  });

  it("can do it only some times", async () => {
    const days = [await day(3), await day(4)];
    const id = await book(days[0]!);
    for (let count = 1; count <= MAX_MOVES; count++) await move(id, days[count % 2]!);
    await expect(move(id, await day(5))).rejects.toThrow("too_many_moves");
    expect(await read(id)).toMatchObject({ moves: MAX_MOVES });
  });

  it.each([0, -1])("cannot do it %i days from the booking", async (days) => {
    const id = await book(await day(days));
    await expect(move(id, await day(3))).rejects.toThrow("too_late_to_move");
  });

  it.each([
    [2, "same_day"],
    [-1, "booking_in_the_past"],
    [30, "booking_too_far"],
  ])("cannot choose the day in %i days", async (days, message) => {
    const id = await book(await day(2));
    await expect(move(id, await day(days))).rejects.toThrow(message);
    expect(await read(id)).toMatchObject({ moves: 0 });
  });

  it("cannot choose a closed day, or none", async () => {
    const id = await book(await day(2));
    const closed = await day(6);
    await db.query("insert into public.closed_dates (closed_on) values ($1)", [closed]);
    await expect(move(id, closed)).rejects.toThrow("day_closed");
    await expect(move(id, null)).rejects.toThrow("booking_in_the_past");
    await db.query("delete from public.closed_dates where closed_on = $1", [closed]);
  });

  it("can leave a day that closed later", async () => {
    const [closed, to] = [await day(6), await day(7)];
    const id = await book(closed);
    await db.query("insert into public.closed_dates (closed_on) values ($1)", [closed]);
    await move(id, to);
    expect(await read(id)).toMatchObject({ date: to });
    await db.query("delete from public.closed_dates where closed_on = $1", [closed]);
  });

  it.each(["rejected", "cancelled", "no_show"])(
    "cannot do it with a %s booking",
    async (status) => {
      const id = await book(await day(2));
      if (status === "no_show") await setStatus(id, "confirmed");
      await setStatus(id, status);
      await expect(move(id, await day(3))).rejects.toThrow("invalid_status_change");
    },
  );

  it("cannot move the booking of someone else, or from a deactivated account", async () => {
    const id = await book(await day(2));
    const to = await day(3);
    await expect(move(id, to, await db.createUser())).rejects.toThrow("booking_not_found");
    await expect(move(id, to, admin)).rejects.toThrow("booking_not_found");
    await db.as(admin, "select public.set_user_active($1, false)", [customer]);
    await expect(move(id, to)).rejects.toThrow("not_allowed");
    expect(await read(id)).toMatchObject({ moves: 0 });
  });
});

describe("a booking with the birthday discount", () => {
  const birthdayDates = async (booking: string | null) =>
    (
      await db.as<{ date: string }>(
        customer,
        "select date::text from public.list_birthday_dates($1) date",
        [booking],
      )
    ).map((row) => row.date);

  beforeEach(async () => {
    customer = await db.createUser({ birth_date: `2000${(await day(4)).slice(4)}` });
  });

  it("moves only to another day of the same birthday", async () => {
    const days = [await day(4), await day(5), await day(6)];
    expect(await birthdayDates(null)).toEqual(days);
    const year = Number(days[0]!.slice(0, 4));
    const id = await book(days[0]!, { birthday_year: year, points: 0 });
    // The discount is used, but this booking can still take any of its days.
    expect(await birthdayDates(null)).toEqual([]);
    expect(await birthdayDates(id)).toEqual(days);
    await expect(move(id, await day(8))).rejects.toThrow("birthday_not_available");
    await move(id, days[2]!);
    expect(await read(id)).toMatchObject({ date: days[2], points: 0 });
  });

  it("does not get the discount by moving to those days", async () => {
    const id = await book(await day(2));
    await move(id, await day(4));
    expect(await read(id)).toMatchObject({ price_cents: 1500000 });
    expect(await birthdayDates(id)).toHaveLength(3);
  });
});
