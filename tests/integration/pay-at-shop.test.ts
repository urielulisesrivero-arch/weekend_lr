import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
/** A day that is not a Thursday, because those give double points. */
let day: string;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  const [row] = await db.query<{ id: string; day: string }>(
    `select id, (select min(d)::date::text from generate_series(
         private.shop_now()::date + 1, private.shop_now()::date + 2, '1 day') d
       where extract(isodow from d) <> 4) as day
     from public.services where name = 'Corte'`,
  );
  service = row!.id;
  day = row!.day;
  await db.query(
    "update public.opening_days set open = true, first_opens = '00:00', first_closes = '23:59', second_opens = null, second_closes = null",
  );
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

type Options = { price?: number; code?: string; atShop?: boolean; balance?: number };

async function book({ price = 1500000, code, atShop = true, balance }: Options = {}) {
  const [row] = await db.as<{ id: string }>(
    customer,
    `select public.create_booking($1, $2, null, $3, $4, false, $5, $6) id`,
    [service, day, price, code ?? null, balance ?? null, atShop],
  );
  return row!.id;
}

const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);
const cancel = (id: string) => db.as(customer, "select public.cancel_booking($1)", [id]);
const pass = (id: string) =>
  db.query("update public.bookings set booking_date = private.shop_now()::date - 1 where id = $1", [
    id,
  ]);

async function account() {
  const [row] = await db.query<{ points: number; money: number }>(
    `select
       (select coalesce(sum(points), 0)::int from public.point_movements where customer_id = $1) as points,
       (select coalesce(sum(amount_cents), 0)::int from public.balance_movements where customer_id = $1) as money`,
    [customer],
  );
  return row!;
}

describe("a booking to pay at the shop", () => {
  it("needs no receipt, and gives nothing until it is paid", async () => {
    const id = await book();
    const [booking] = await db.query("select * from public.bookings where id = $1", [id]);
    expect(booking).toMatchObject({
      status: "pending",
      pay_at_shop: true,
      paid_with_balance: false,
      receipt_path: null,
      price_cents: 1500000,
    });
    expect(await account()).toEqual({ points: 0, money: 0 });
    await setStatus(id, "confirmed");
    expect(await account()).toEqual({ points: 100, money: 0 });
    await expect(setStatus(id, "confirmed")).rejects.toThrow("invalid_status_change");
  });

  it("still needs a receipt when the customer does not choose it", async () => {
    await expect(book({ atShop: false })).rejects.toThrow("receipt_required");
  });

  it("is not a sale until it is paid", async () => {
    const total = async () => {
      const [row] = await db.as<{ total: number }>(
        admin,
        "select (public.get_statistics($1, $1) ->> 'total_cents')::int as total",
        [day],
      );
      return row!.total;
    };
    const before = await total();
    const id = await book();
    expect(await total()).toBe(before);
    await setStatus(id, "confirmed");
    expect(await total()).toBe(before + 1500000);
  });

  it("counts for the missions only once it is paid", async () => {
    await db.query(
      "insert into public.missions (name, points, goal, period) values ('Uno', 50, 1, 'once')",
    );
    const id = await book();
    expect((await account()).points).toBe(0);
    await setStatus(id, "confirmed");
    expect((await account()).points).toBe(150);
    await setStatus(id, "no_show");
    expect((await account()).points).toBe(0);
    await db.query("update public.missions set active = false where name = 'Uno'");
  });

  it("cannot be marked as paid by its customer", async () => {
    const id = await book();
    await expect(
      db.as(customer, "select public.set_booking_status($1, 'confirmed')", [id]),
    ).rejects.toThrow("not_allowed");
    await expect(
      db.as(customer, "update public.bookings set status = 'confirmed' where id = $1", [id]),
    ).rejects.toThrow("permission denied");
    expect(await account()).toEqual({ points: 0, money: 0 });
  });

  it("leaves no money or points, and no debt, when the customer does not come", async () => {
    const id = await book();
    await pass(id);
    await setStatus(id, "no_show");
    expect(await account()).toEqual({ points: 0, money: 0 });
  });

  it.each(["cancelled", "rejected"])("leaves nothing in favor when it is %s", async (status) => {
    await setStatus(await book(), status);
    expect(await account()).toEqual({ points: 0, money: 0 });
  });

  it("can be cancelled by the customer, who owes nothing", async () => {
    await cancel(await book());
    expect(await account()).toEqual({ points: 0, money: 0 });
  });

  it.each(["cancelled", "no_show"])("keeps the money once paid, if it is %s later", async (to) => {
    const id = await book();
    await setStatus(id, "confirmed");
    await setStatus(id, to);
    expect(await account()).toEqual({ points: 0, money: 1500000 });
  });

  it("uses a code, and gives it back when the customer does not come", async () => {
    await setStatus(await book(), "confirmed");
    await db.query(
      `insert into public.redemptions (customer_id, code, points, discount_percent)
       values ($1, 'SHOP1', 400, 20)`,
      [customer],
    );
    const id = await book({ price: 1200000, code: "SHOP1" });
    await setStatus(id, "no_show");
    const [code] = await db.query("select status from public.redemptions where code = 'SHOP1'");
    expect(code).toEqual({ status: "refunded" });
  });

  it("is one at a time, until it is paid, cancelled, or its day passes", async () => {
    const first = await book();
    await expect(book()).rejects.toThrow("unpaid_booking_pending");
    await setStatus(first, "confirmed");
    const second = await book();
    await cancel(second);
    const third = await book();
    await pass(third);
    await book();
  });

  it("does not stop the customer from booking with a transfer", async () => {
    await book();
    const path = `${customer}/receipt.pdf`;
    await db.as(customer, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
      path,
    ]);
    await db.as(customer, "select public.create_booking($1, $2, $3, 1500000)", [
      service,
      day,
      path,
    ]);
  });

  it("cannot also be paid with the balance", async () => {
    await db.as(admin, "select public.add_balance_note($1, 2000000, 'A favor')", [customer]);
    await expect(book({ balance: 2000000 })).rejects.toThrow("bookings_receipt_or_balance");
    expect(await account()).toEqual({ points: 0, money: 2000000 });
  });
});

it("only a booking to pay at the shop can be missed without being confirmed", async () => {
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings
       (customer_id, service_id, booking_date, price_cents, points, receipt_path)
     values ($1, $2, private.shop_now()::date, 1500000, 100, $3) returning id`,
    [customer, service, `${customer}/transfer.pdf`],
  );
  await expect(setStatus(row!.id, "no_show")).rejects.toThrow("invalid_status_change");
});

it("the data of a customer who missed one can be deleted", async () => {
  const id = await book();
  await pass(id);
  await expect(db.as(admin, "select public.erase_customer($1)", [customer])).rejects.toThrow(
    "has_active_bookings",
  );
  await setStatus(id, "no_show");
  await db.as(admin, "select public.erase_customer($1)", [customer]);
  const [booking] = await db.query("select customer_id from public.bookings where id = $1", [id]);
  expect(booking).toEqual({ customer_id: null });
});
