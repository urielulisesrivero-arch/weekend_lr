import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

const PRICE = 1_500_000;
const HALF = 750_000;

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
let receipts = 0;

const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
/** Next year, so it is never in the past, and far from January 1, where the birthday changes year. */
const BIRTHDAY = `${new Date().getUTCFullYear() + 1}-06-10`;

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
  // The year 2000 has a February 29, so every date exists in it.
  customer = await db.createUser({ birth_date: `2000${BIRTHDAY.slice(4)}` });
});
afterAll(() => db.close());

async function book({
  date = BIRTHDAY,
  price = HALF,
  code = null as string | null,
  birthday = true,
  atShop = false,
} = {}) {
  const path = `${customer}/${++receipts}.pdf`;
  await db.as(customer, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    path,
  ]);
  const [row] = await db.as<{ id: string }>(
    customer,
    "select public.create_booking($1, $2, $3, $4, $5, $6, null, $7) id",
    [service, date, path, price, code, birthday, atShop],
  );
  return row!.id;
}

const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);

async function birthdayYear(birth: string, date: string) {
  const [row] = await db.query<{ year: number | null }>(
    "select private.birthday_year($1::date, $2::date) as year",
    [birth, date],
  );
  return row!.year;
}

/** Changes the time that the database reads, as SQL. */
const setClock = (time: string) =>
  db.query(`create or replace function private.shop_now() returns timestamp
    language sql stable set search_path = '' as $$ select ${time} $$`);

describe("birthday discount", () => {
  // Customers can only book the next days.
  beforeAll(() => setClock(`timestamp '${addDays(BIRTHDAY, -5)} 12:00'`));
  afterAll(() => setClock("now() at time zone 'America/Argentina/Buenos_Aires'"));

  it("takes half of the price and gives no points, even on a Thursday", async () => {
    for (let days = 0; days < 7; days++) {
      // Each weekday needs its own birthday.
      const date = addDays(BIRTHDAY, days);
      customer = await db.createUser({ birth_date: `2000${date.slice(4)}` });
      const id = await book({ date });
      expect(
        await db.query(
          "select price_cents, points, birthday_year from public.bookings where id = $1",
          [id],
        ),
      ).toEqual([{ price_cents: HALF, points: 0, birthday_year: Number(date.slice(0, 4)) }]);
      await setStatus(id, "confirmed");
      expect(
        await db.query("select points from public.points_balances where customer_id = $1", [
          customer,
        ]),
      ).toEqual([{ points: 0 }]);
    }
  });

  it.each([1, 2])("is valid %i days after the birthday", async (days) => {
    await expect(book({ date: addDays(BIRTHDAY, days) })).resolves.toBeTruthy();
  });

  it.each([-1, 3])("is not valid %i days from the birthday", async (days) => {
    await expect(book({ date: addDays(BIRTHDAY, days) })).rejects.toThrow("birthday_not_available");
  });

  it("is optional, and is not applied by itself", async () => {
    await expect(book({ birthday: false })).rejects.toThrow("price_changed");
    await expect(book({ price: PRICE })).rejects.toThrow("price_changed");
    await book({ birthday: false, price: PRICE });
    await book();
  });

  it.each(["pending", "confirmed", "no_show"])("is used once with a %s booking", async (status) => {
    const id = await book();
    if (status !== "pending") await setStatus(id, "confirmed");
    if (status === "no_show") await setStatus(id, "no_show");
    await expect(book({ date: addDays(BIRTHDAY, 1) })).rejects.toThrow("birthday_not_available");
  });

  it("is used once even if an admin corrects the birth date", async () => {
    await book();
    await db.as(admin, "select public.set_birth_date($1, $2)", [
      customer,
      `2000${addDays(BIRTHDAY, 1).slice(4)}`,
    ]);
    await expect(book({ date: addDays(BIRTHDAY, 1) })).rejects.toThrow("birthday_not_available");
  });

  it.each(["rejected", "cancelled"])("can be used again after a %s booking", async (status) => {
    await setStatus(await book(), status);
    await expect(book()).resolves.toBeTruthy();
  });

  it("is lost when the customer misses a booking to pay at the shop", async () => {
    await setStatus(await book({ atShop: true }), "no_show");
    await expect(book({ atShop: true })).rejects.toThrow("birthday_not_available");
  });

  it("is kept when the customer cancels a booking to pay at the shop, or the shop does", async () => {
    await db.as(customer, "select public.cancel_booking($1)", [await book({ atShop: true })]);
    await setStatus(await book({ atShop: true }), "cancelled");
    await book({ atShop: true });
  });

  it("can be used again on the next birthday", async () => {
    await book();
    await db.query("update public.bookings set birthday_year = birthday_year - 1");
    await expect(book()).resolves.toBeTruthy();
  });

  it("does not add up with a code", async () => {
    await expect(book({ code: "AB12C" })).rejects.toThrow("one_discount_only");
  });

  it("still explains when a receipt is used twice", async () => {
    await book();
    await expect(
      db.as(customer, "select public.create_booking($1, $2, $3, $4)", [
        service,
        BIRTHDAY,
        `${customer}/${receipts}.pdf`,
        PRICE,
      ]),
    ).rejects.toThrow(/receipt_path/);
  });

  it.each([
    ["1990-05-27", "2027-05-26", null],
    ["1990-05-27", "2027-05-27", 2027],
    ["1990-05-27", "2027-05-29", 2027],
    ["1990-05-27", "2027-05-30", null],
    // Into the next month.
    ["1990-04-29", "2027-05-01", 2027],
    ["1990-04-29", "2027-05-02", null],
    // Into the next year: the discount still belongs to the birthday in December.
    ["1990-12-30", "2026-12-30", 2026],
    ["1990-12-30", "2027-01-01", 2026],
    ["1990-12-30", "2027-01-02", null],
    ["1990-12-31", "2027-01-02", 2026],
    ["1990-01-01", "2026-12-31", null],
    ["1990-01-01", "2027-01-01", 2027],
    // Born on February 29, in a leap year and in another year.
    ["2000-02-29", "2028-02-28", null],
    ["2000-02-29", "2028-02-29", 2028],
    ["2000-02-29", "2028-03-02", 2028],
    ["2000-02-29", "2028-03-03", null],
    ["2000-02-29", "2027-02-27", null],
    ["2000-02-29", "2027-02-28", 2027],
    ["2000-02-29", "2027-03-02", 2027],
    ["2000-02-29", "2027-03-03", null],
    // Born on February 28, before a leap day.
    ["1990-02-28", "2028-03-01", 2028],
    ["1990-02-28", "2028-03-02", null],
  ])("for a birthday on %s, %s belongs to %s", async (birth, date, year) => {
    expect(await birthdayYear(birth, date)).toBe(year);
  });
});

describe("birthday discount with closed days", () => {
  // In 2027, June 11 is a Friday.
  const FRIDAY = "1990-06-11";

  beforeEach(() => db.query("update public.opening_days set open = weekday not in (0, 1)"));
  afterEach(async () => {
    await db.query("update public.opening_days set open = true");
    await db.query("delete from public.closed_dates");
    await db.query("delete from public.special_dates");
  });

  /** The days of June 2027 with the discount. */
  const daysFor = async (birth: string) => {
    const rows = await db.query<{ day: number }>(
      `select extract(day from date)::integer as day
       from generate_series('2027-06-01'::timestamp, '2027-06-30', '1 day') date
       where private.birthday_year($1::date, date::date) is not null order by date`,
      [birth],
    );
    return rows.map((row) => row.day);
  };

  it("counts three open days: Friday, Saturday and Tuesday", async () => {
    expect(await daysFor(FRIDAY)).toEqual([11, 12, 15]);
  });

  it("starts on the first open day when the birthday is on a closed one", async () => {
    expect(await daysFor("1990-06-13")).toEqual([15, 16, 17]);
  });

  it("skips closed dates and counts the special ones", async () => {
    await db.query(
      "insert into public.closed_dates (closed_on, reason) values ('2027-06-12', 'Feriado')",
    );
    expect(await daysFor(FRIDAY)).toEqual([11, 15, 16]);
    await db.query(
      `insert into public.special_dates (special_on, first_opens, first_closes)
       values ('2027-06-13', '10:00', '13:00')`,
    );
    expect(await daysFor(FRIDAY)).toEqual([11, 13, 15]);
  });

  it("is not lost when a long closure covers the birthday", async () => {
    await db.query(
      `insert into public.closed_dates (closed_on, reason)
       select date::date, 'Vacaciones' from generate_series('2027-06-08'::timestamp, '2027-06-20', '1 day') date`,
    );
    expect(await daysFor(FRIDAY)).toEqual([22, 23, 24]);
  });
});

describe("the birthday dates offered to the customer", () => {
  const offered = async () => {
    const rows = await db.as<{ date: string }>(
      customer,
      "select date::text from public.list_birthday_dates() date",
    );
    return rows.map((row) => row.date);
  };
  let today: string;

  beforeEach(async () => {
    const [row] = await db.query<{ today: string }>(
      "select private.shop_now()::date::text as today",
    );
    today = row!.today;
    await db.query("update public.profiles set birth_date = $1 where id = $2", [
      `2000${addDays(today, 4).slice(4)}`,
      customer,
    ]);
  });

  it("are the three days, until the discount is used", async () => {
    const dates = [4, 5, 6].map((days) => addDays(today, days));
    expect(await offered()).toEqual(dates);
    const id = await book({ date: dates[2] });
    expect(await offered()).toEqual([]);
    await setStatus(id, "cancelled");
    expect(await offered()).toEqual(dates);
  });

  it("do not include past days", async () => {
    await db.query("update public.profiles set birth_date = $1 where id = $2", [
      `2000${addDays(today, -1).slice(4)}`,
      customer,
    ]);
    expect(await offered()).toEqual([today, addDays(today, 1)]);
  });

  it("are not available to visitors", async () => {
    await expect(db.as(null, "select public.list_birthday_dates()")).rejects.toThrow(
      /permission denied/,
    );
  });
});
