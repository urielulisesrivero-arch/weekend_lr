import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { birthdayYear } from "@/features/birthday-discount/domain/birthday";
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
} = {}) {
  const path = `${customer}/${++receipts}.pdf`;
  await db.as(customer, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    path,
  ]);
  const [row] = await db.as<{ id: string }>(
    customer,
    "select public.create_booking($1, $2, $3, $4, $5, $6) id",
    [service, date, path, price, code, birthday],
  );
  return row!.id;
}

const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);

describe("birthday discount", () => {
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

  it("covers the same days as the page", async () => {
    const births = ["2000-02-28", "2000-02-29", "1999-03-01", "1990-04-29", "1990-12-30"];
    births.push("1990-12-31", "1990-01-01");
    const rows = await db.query<{ birth: string; date: string; year: number | null }>(
      `select birth, date::date::text date, private.birthday_year(birth::date, date::date) as year
       from unnest($1::text[]) birth,
         generate_series('2026-12-01'::timestamp, '2029-01-10', '1 day') date`,
      [births],
    );
    expect(rows.length).toBeGreaterThan(5000);
    const different = rows.filter(({ birth, date, year }) => birthdayYear(birth, date) !== year);
    expect(different).toEqual([]);
  });
});
