import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

/** Adds a pending booking of 100 points, a number of days from today in the shop. */
async function book(days = 2) {
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings
       (customer_id, service_id, booking_date, price_cents, points, receipt_path)
     values ($1, $2, private.shop_now()::date + $3::integer, 1500000, 100, $4) returning id`,
    [customer, service, days, `${customer}/${++receipts}.pdf`],
  );
  return row!.id;
}

const cancel = (id: string, user = customer) =>
  db.as(user, "select public.cancel_booking($1)", [id]);
const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);

async function statusOf(id: string) {
  const [row] = await db.query<{ status: string }>(
    "select status from public.bookings where id = $1",
    [id],
  );
  return row!.status;
}

async function balance() {
  const [row] = await db.query<{ points: number }>(
    "select points from public.points_balances where customer_id = $1",
    [customer],
  );
  return row?.points ?? 0;
}

describe("a customer who cancels", () => {
  it.each([1, 2])("can do it %i days before a pending booking", async (days) => {
    const id = await book(days);
    await cancel(id);
    expect(await statusOf(id)).toBe("cancelled");
    expect(await balance()).toBe(0);
  });

  it("loses the points of a confirmed booking, only once", async () => {
    await setStatus(await book(), "confirmed");
    const id = await book();
    await setStatus(id, "confirmed");
    expect(await balance()).toBe(200);
    await cancel(id);
    expect(await balance()).toBe(100);
    await expect(cancel(id)).rejects.toThrow("invalid_status_change");
    expect(await balance()).toBe(100);
  });

  it("gets back the points redeemed for the booking", async () => {
    const id = await book();
    await db.query(
      `with used as (
         insert into public.redemptions
           (customer_id, booking_id, code, points, discount_percent, status)
         values ($1, $2, 'CANC1', 400, 20, 'used') returning id
       )
       insert into public.point_movements (customer_id, kind, points, redemption_id)
       select $1, 'redeemed', -400, id from used`,
      [customer, id],
    );
    expect(await balance()).toBe(-400);
    await cancel(id);
    expect(await balance()).toBe(0);
  });

  // Without a time, nobody could tell a cancelled booking from one that already happened.
  it.each([0, -1])("cannot do it %i days from the booking", async (days) => {
    const id = await book(days);
    await setStatus(id, "confirmed");
    await expect(cancel(id)).rejects.toThrow("too_late_to_cancel");
    expect(await statusOf(id)).toBe("confirmed");
  });

  it.each(["rejected", "no_show"])("cannot do it with a %s booking", async (status) => {
    const id = await book();
    if (status === "no_show") await setStatus(id, "confirmed");
    await setStatus(id, status);
    await expect(cancel(id)).rejects.toThrow("invalid_status_change");
    expect(await statusOf(id)).toBe(status);
  });

  it("cannot cancel the booking of someone else", async () => {
    const id = await book();
    await expect(cancel(id, await db.createUser())).rejects.toThrow("booking_not_found");
    await expect(cancel(id, admin)).rejects.toThrow("booking_not_found");
    expect(await statusOf(id)).toBe("pending");
  });

  it("cannot do it from a deactivated account", async () => {
    const id = await book();
    await db.as(admin, "select public.set_user_active($1, false)", [customer]);
    await expect(cancel(id)).rejects.toThrow("not_allowed");
    expect(await statusOf(id)).toBe("pending");
  });

  it("cannot skip the rules through the shared function", async () => {
    const id = await book();
    await expect(
      db.as(customer, "select private.change_booking_status($1, 'confirmed')", [id]),
    ).rejects.toThrow(/permission denied/);
  });
});
