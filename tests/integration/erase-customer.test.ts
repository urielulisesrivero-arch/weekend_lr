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
  service = (await db.query<{ id: string }>("select id from public.services limit 1"))[0]!.id;
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

async function addBooking(status: string, days: number, user = customer) {
  const path = `${user}/${++receipts}.pdf`;
  await db.query(`insert into storage.objects (bucket_id, name) values ('receipts', $1)`, [path]);
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings
       (customer_id, service_id, booking_date, status, price_cents, points, receipt_path,
        rejection_reason)
     values ($1, $2, private.shop_now()::date + $3::integer, $4, 1000000, 100, $5, $6)
     returning id`,
    [user, service, days, status, path, status === "rejected" ? "Es de Ana" : null],
  );
  await db.query(
    "update storage.objects set created_at = now() - interval '30 hours' where name = $1",
    [path],
  );
  return { id: row!.id, path };
}
const erase = (user: string | null, id = customer) =>
  db.as(user, "select public.erase_customer($1)", [id]);
const statistics = () =>
  db.as(admin, "select public.get_statistics('2020-01-01', '2100-01-01') data");

it("deletes everything about the customer, and keeps the statistics", async () => {
  const other = await db.createUser();
  const kept = await addBooking("confirmed", 5, other);
  const confirmed = await addBooking("confirmed", -3);
  const rejected = await addBooking("rejected", 3);
  await db.query(
    "insert into public.point_movements (customer_id, kind, points, booking_id) values ($1, 'booking_earned', 100, $2)",
    [customer, confirmed.id],
  );
  await db.query(
    `insert into public.redemptions (customer_id, code, points, discount_percent, status, booking_id)
     values ($1, 'AAAA1', 20, 20, 'used', $2), ($1, 'AAAA2', 30, 20, 'active', null)`,
    [customer, confirmed.id],
  );
  await db.as(admin, "select public.add_balance_note($1, 500, 'Vive cerca')", [customer]);
  await db.query(
    `insert into auth.audit_log_entries (payload) values
       (json_build_object('actor_id', $1::text)),
       (json_build_object('actor_id', 'x', 'traits', json_build_object('user_id', $1::text))),
       (json_build_object('actor_id', $2::text))`,
    [customer, other],
  );
  const before = await statistics();

  await erase(admin);

  expect(await statistics()).toEqual(before);
  for (const table of ["auth.users", "public.profiles"]) {
    expect(await db.query(`select 1 from ${table} where id = $1`, [customer])).toEqual([]);
  }
  for (const table of ["bookings", "redemptions", "point_movements", "balance_movements"]) {
    const rows = await db.query(`select 1 from public.${table} where customer_id = $1`, [customer]);
    expect(rows, table).toEqual([]);
  }
  expect(await db.query("select payload ->> 'actor_id' id from auth.audit_log_entries")).toEqual([
    { id: other },
  ]);
  const bookings = await db.query(
    "select status, price_cents, receipt_path, rejection_reason from public.bookings where id = any($1) order by status",
    [[confirmed.id, rejected.id]],
  );
  const empty = { price_cents: 1000000, receipt_path: null, rejection_reason: null };
  expect(bookings).toEqual([
    { status: "confirmed", ...empty },
    { status: "rejected", ...empty },
  ]);
  // The daily task deletes these files. The ones of other customers stay.
  const unused = (
    await db.query<{ path: string }>("select path from public.list_unused_receipts()")
  ).map(({ path }) => path);
  expect(unused).toEqual(expect.arrayContaining([confirmed.path, rejected.path]));
  expect(unused).not.toContain(kept.path);
  // A mission that changes counts the bookings again, and skips the ones without a customer.
  await db.query("update public.missions set active = true");
  await db.query("update public.missions set goal = 1 where goal > 1");
});

it.each([
  ["pending", -3],
  ["pending", 3],
  ["confirmed", 0],
  ["confirmed", 3],
])("waits for a %s booking in %i days", async (status, days) => {
  await addBooking(status, days);
  await expect(erase(admin)).rejects.toThrow("has_active_bookings");
  expect(await db.query("select 1 from public.profiles where id = $1", [customer])).toHaveLength(1);
});

it("only works for admins, and only with customers", async () => {
  for (const user of [customer, await db.createUser()]) {
    await expect(erase(user)).rejects.toThrow("not_allowed");
  }
  await expect(erase(null)).rejects.toThrow(/permission denied/);
  await expect(erase(admin, admin)).rejects.toThrow("user_is_admin");
  await expect(erase(admin, crypto.randomUUID())).rejects.toThrow("user_not_found");
});

it("does not leave the bookings of an account without a receipt", async () => {
  const { id } = await addBooking("confirmed", -3);
  await expect(
    db.query("update public.bookings set receipt_path = null where id = $1", [id]),
  ).rejects.toThrow("bookings_receipt_or_balance");
});
