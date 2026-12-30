import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let customer: string;
let service: string;
let tomorrow: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  const [row] = await db.query<{ id: string; tomorrow: string }>(
    `select id, (private.shop_now()::date + 1)::text as tomorrow
     from public.services where name = 'Corte'`,
  );
  service = row!.id;
  tomorrow = row!.tomorrow;
});
beforeEach(async () => {
  await db.query("delete from public.bookings");
  await db.query("delete from public.closed_dates");
  await db.query(
    "update public.opening_days set open = true, first_opens = '10:00', first_closes = '13:00', second_opens = null, second_closes = null",
  );
  customer = await db.createUser({ full_name: "Ana Pérez" });
});
afterAll(() => db.close());

async function book(
  changes: { days?: number; status?: string; birthday?: number; atShop?: boolean } = {},
) {
  const { days = 1, status = "confirmed", birthday = null, atShop = false } = changes;
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings (customer_id, service_id, booking_date, price_cents, points,
       receipt_path, status, birthday_year, pay_at_shop)
     values ($1, $2, private.shop_now()::date + $3::integer, 1500000, 100, $4, $5, $6, $7) returning id`,
    [
      customer,
      service,
      days,
      atShop ? null : `${customer}/${++receipts}.pdf`,
      status,
      birthday,
      atShop,
    ],
  );
  return row!.id;
}

type Reminder = { booking_id: string; email: string };
const claim = (date = tomorrow) =>
  db.query<Reminder>("select * from public.claim_booking_reminders($1)", [date]);

describe("the reminders of the bookings", () => {
  it("take each confirmed booking of tomorrow only once", async () => {
    const id = await book();
    const reminders = await claim();
    expect(reminders).toMatchObject([
      {
        booking_id: id,
        full_name: "Ana Pérez",
        service_name: "Corte",
        companion_services: [],
        has_birthday_discount: false,
        pay_at_shop_cents: null,
      },
    ]);
    expect(reminders[0]!.email).toMatch(/@example\.com$/);
    expect(await claim()).toEqual([]);
  });

  it("leave out the other days and the bookings that are not confirmed", async () => {
    await book({ days: 0 });
    await book({ days: 2 });
    for (const status of ["pending", "rejected", "cancelled", "no_show"]) await book({ status });
    expect(await claim()).toEqual([]);
  });

  it("include the ones to pay at the shop, with the amount until it is paid", async () => {
    await book({ status: "pending", atShop: true });
    expect(await claim()).toMatchObject([{ pay_at_shop_cents: 1500000 }]);
    await book({ status: "confirmed", atShop: true });
    expect(await claim()).toMatchObject([{ pay_at_shop_cents: null }]);
    for (const status of ["rejected", "cancelled", "no_show"]) await book({ status, atShop: true });
    expect(await claim()).toEqual([]);
  });

  it("name the services of the companions, in order", async () => {
    const id = await book();
    await db.query(
      `insert into public.booking_companions (booking_id, position, service_id)
       select $1, case name when 'Barba' then 1 else 2 end, id from public.services
       where name in ('Barba', 'Corte y barba')`,
      [id],
    );
    expect(await claim()).toMatchObject([{ companion_services: ["Barba", "Corte y barba"] }]);
  });

  it("say which ones have the birthday discount", async () => {
    await book({ birthday: 2026 });
    expect(await claim()).toMatchObject([{ has_birthday_discount: true }]);
  });

  it("do not depend on the news, and reach whoever has no news", async () => {
    await db.query("update public.profiles set news_accepted_at = null where id = $1", [customer]);
    await book();
    expect(await claim()).toHaveLength(1);
  });

  it("wait while the day is closed", async () => {
    await book();
    await db.query("insert into public.closed_dates (closed_on) values ($1)", [tomorrow]);
    expect(await claim()).toEqual([]);
    await db.query("delete from public.closed_dates");
    await db.query("update public.opening_days set open = false");
    expect(await claim()).toEqual([]);
    await db.query("update public.opening_days set open = true");
    expect(await claim()).toHaveLength(1);
  });

  it("come in batches", async () => {
    for (let count = 0; count < 51; count++) await book();
    expect(await claim()).toHaveLength(50);
    expect(await claim()).toHaveLength(1);
    expect(await claim()).toEqual([]);
  });

  it("are only for the server", async () => {
    for (const user of [customer, await db.createAdmin(), null]) {
      await expect(
        db.as(user, "select * from public.claim_booking_reminders($1)", [tomorrow]),
      ).rejects.toThrow("permission denied");
    }
  });
});
