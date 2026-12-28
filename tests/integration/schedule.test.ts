import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DAYS_AHEAD } from "@/features/schedule/domain/open-dates";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let receipts = 0;

const SPECIAL_DATE =
  "insert into public.special_dates (special_on, first_opens, first_closes) values ($1, $2, $3)";

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

/** The next date on this weekday, at least two days ahead. 0 is Sunday. */
function next(weekday: number) {
  const date = new Date(Date.now() + 2 * 86_400_000);
  while (date.getUTCDay() !== weekday) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

async function book(date: string) {
  const path = `${customer}/${++receipts}.pdf`;
  await db.as(customer, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    path,
  ]);
  return db.as(
    customer,
    `select public.create_booking(
      (select id from public.services where name = 'Corte'), $1, $2, 1500000)`,
    [date, path],
  );
}

describe("booking on opening days", () => {
  it("accepts the last day that the page offers, and refuses the next one", async () => {
    const [last, after] = await db.query<{ date: string }>(
      `select (private.shop_now()::date + days)::text as date
       from generate_series($1::int - 1, $1::int) days order by days`,
      [DAYS_AHEAD],
    );
    await db.as(admin, SPECIAL_DATE, [last!.date, "10:00", "13:00"]);
    await db.as(admin, SPECIAL_DATE, [after!.date, "10:00", "13:00"]);
    await expect(book(last!.date)).resolves.toHaveLength(1);
    await expect(book(after!.date)).rejects.toThrow("booking_too_far");
    await expect(book("2035-01-10")).rejects.toThrow("booking_too_far");
    await db.query("delete from public.special_dates");
  });

  it.each([2, 3, 4, 5, 6])("accepts weekday %i", async (weekday) => {
    await expect(book(next(weekday))).resolves.toHaveLength(1);
  });

  it.each([0, 1])("refuses weekday %i, when the shop is closed", async (weekday) => {
    await expect(book(next(weekday))).rejects.toThrow("day_closed");
  });

  it("accepts Mondays as soon as an admin opens them", async () => {
    await db.as(
      admin,
      `update public.opening_days
       set open = true, first_opens = '10:30', first_closes = '13:30' where weekday = 1`,
    );
    await expect(book(next(1))).resolves.toHaveLength(1);
    await db.as(admin, "update public.opening_days set open = false where weekday = 1");
    await expect(book(next(1))).rejects.toThrow("day_closed");
  });

  it("refuses a single closed date until it is opened again", async () => {
    const date = next(2);
    await db.as(admin, "insert into public.closed_dates values ($1, 'Feriado')", [date]);
    await expect(book(date)).rejects.toThrow("day_closed");
    await db.as(admin, "delete from public.closed_dates where closed_on = $1", [date]);
    await expect(book(date)).resolves.toHaveLength(1);
  });

  it("accepts a single special date on a weekday that is closed", async () => {
    const date = next(0);
    await db.as(admin, SPECIAL_DATE, [date, "10:00", "13:00"]);
    await expect(book(date)).resolves.toHaveLength(1);
    const nextWeek = new Date(Date.parse(date) + 7 * 86_400_000).toISOString().slice(0, 10);
    await expect(book(nextWeek)).rejects.toThrow("day_closed");

    await db.as(admin, "insert into public.closed_dates values ($1, '')", [date]);
    await expect(book(date)).rejects.toThrow("day_closed");
    await db.as(admin, "delete from public.closed_dates where closed_on = $1", [date]);

    await db.as(admin, "delete from public.special_dates where special_on = $1", [date]);
    await expect(book(date)).rejects.toThrow("day_closed");
  });

  it("closes a special date at its own time, not at the usual one", async () => {
    const [row] = await db.query<{ today: string; weekday: number }>(
      "select private.shop_now()::date::text today, extract(dow from private.shop_now())::int weekday",
    );
    await db.as(
      admin,
      `update public.opening_days set open = true, first_opens = '00:00', first_closes = '24:00',
       second_opens = null, second_closes = null where weekday = $1`,
      [row!.weekday],
    );
    await db.as(admin, SPECIAL_DATE, [row!.today, "00:00", "00:00:00.001"]);
    await expect(book(row!.today)).rejects.toThrow("day_closed");
    await db.as(admin, "delete from public.special_dates where special_on = $1", [row!.today]);
    await expect(book(row!.today)).resolves.toHaveLength(1);
  });

  it.each([
    ["13:00", "10:00"],
    ["10:00", null],
    [null, null],
  ])("refuses a special date from %s to %s", async (opens, closes) => {
    await expect(db.as(admin, SPECIAL_DATE, ["2030-01-06", opens, closes])).rejects.toThrow(
      "violates",
    );
  });

  it("lets everyone read special dates, and only admins change them", async () => {
    await db.as(admin, SPECIAL_DATE, ["2030-01-06", "10:00", "13:00"]);
    expect(await db.as(null, "select * from public.special_dates")).toHaveLength(1);
    await expect(db.as(customer, SPECIAL_DATE, ["2030-01-13", "10:00", "13:00"])).rejects.toThrow();
    expect(
      await db.as(customer, "delete from public.special_dates returning special_on"),
    ).toHaveLength(0);
    await db.as(admin, "delete from public.special_dates");
  });

  it("stops taking bookings for today at closing time", async () => {
    const [row] = await db.query<{ today: string; weekday: number }>(
      "select private.shop_now()::date::text today, extract(dow from private.shop_now())::int weekday",
    );
    const hours =
      "update public.opening_days set open = true, first_opens = $2, first_closes = $3, second_opens = null, second_closes = null where weekday = $1";
    await db.as(admin, hours, [row!.weekday, "00:00", "00:00:00.001"]);
    await expect(book(row!.today)).rejects.toThrow("day_closed");
    await db.as(admin, hours, [row!.weekday, "00:00", "24:00"]);
    await expect(book(row!.today)).resolves.toHaveLength(1);
  });
});

describe("changing the schedule", () => {
  it.each([
    ["an open day without hours", "open = true, first_opens = null, first_closes = null"],
    ["closing before opening", "first_opens = '13:00', first_closes = '10:00'"],
    ["overlapping ranges", "second_opens = '11:00', second_closes = '22:00'"],
    ["an unfinished range", "second_opens = '17:00', second_closes = null"],
  ])("refuses %s", async (_case, changes) => {
    await db.query(
      `update public.opening_days set open = true, first_opens = '10:30', first_closes = '13:30',
       second_opens = null, second_closes = null where weekday = 3`,
    );
    await expect(
      db.as(admin, `update public.opening_days set ${changes} where weekday = 3`),
    ).rejects.toThrow(/check constraint/);
  });

  it("lets everyone read it, and only admins change it", async () => {
    expect(await db.as(null, "select * from public.opening_days")).toHaveLength(7);
    expect(
      await db.as(customer, "update public.opening_days set open = false returning weekday"),
    ).toEqual([]);
    await expect(
      db.as(customer, "insert into public.closed_dates values ('2030-01-01', '')"),
    ).rejects.toThrow(/row-level security/);
    await db.as(admin, "insert into public.closed_dates values ('2030-01-01', '')");
    expect(await db.as(customer, "delete from public.closed_dates returning closed_on")).toEqual(
      [],
    );
  });
});
