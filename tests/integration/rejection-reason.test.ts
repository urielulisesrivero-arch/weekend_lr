import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let booking: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  customer = await db.createUser();
});
beforeEach(async () => {
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings
       (customer_id, service_id, booking_date, price_cents, points, receipt_path)
     select $1, id, current_date + 2, price_cents, points, $2 from public.services limit 1
     returning id`,
    [customer, `${customer}/${++receipts}.pdf`],
  );
  booking = row!.id;
});
afterAll(() => db.close());

const change = (user: string | null, status: string, reason: string | null) =>
  db.as(user, "select public.set_booking_status($1, $2, $3)", [booking, status, reason]);

const read = (user: string | null) =>
  db.as(user, "select status, rejection_reason from public.bookings where id = $1", [booking]);

it("shows the reason only to that customer and the admins", async () => {
  await change(admin, "rejected", "No llegó el dinero.");
  const rejected = [{ status: "rejected", rejection_reason: "No llegó el dinero." }];
  expect(await read(customer)).toEqual(rejected);
  expect(await read(admin)).toEqual(rejected);
  expect(await read(await db.createUser())).toEqual([]);
  await expect(read(null)).rejects.toThrow("permission denied");
});

it("does not let customers write a reason", async () => {
  await expect(change(customer, "rejected", "Otro")).rejects.toThrow("not_allowed");
  await expect(change(null, "rejected", "Otro")).rejects.toThrow("permission denied");
  await expect(
    db.as(customer, "update public.bookings set rejection_reason = 'Otro' where id = $1", [
      booking,
    ]),
  ).rejects.toThrow("permission denied");
});

it.each([
  ["rejected", "  "],
  ["rejected", "a".repeat(301)],
  ["confirmed", "No llegó el dinero."],
])("changes nothing when the booking is %s with the reason %j", async (status, reason) => {
  await expect(change(admin, status, reason)).rejects.toThrow("bookings_rejection_reason_check");
  expect(await read(admin)).toEqual([{ status: "pending", rejection_reason: null }]);
});

it("still rejects without a reason, as the site did before", async () => {
  await db.as(admin, "select public.set_booking_status($1, 'rejected')", [booking]);
  expect(await read(customer)).toEqual([{ status: "rejected", rejection_reason: null }]);
});
