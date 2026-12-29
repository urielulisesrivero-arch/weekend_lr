import { afterAll, beforeAll, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let ana: string;
let eva: string;
let service: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  ana = await db.createUser({ full_name: "Ana Prueba" });
  eva = await db.createUser({ full_name: "Eva Prueba" });
  service = (await db.query<{ id: string }>("select id from public.services limit 1"))[0]!.id;
});
afterAll(() => db.close());

/** A booking with a receipt. The same eTag means the same content, as in Supabase. */
async function addBooking(user: string, date: string, eTag: string | null, status = "pending") {
  const path = `${user}/${++receipts}.pdf`;
  await db.query(
    "insert into storage.objects (bucket_id, name, metadata) values ('receipts', $1, $2)",
    [path, eTag && { eTag: `"${eTag}"` }],
  );
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings
       (customer_id, service_id, booking_date, status, price_cents, points, receipt_path)
     values ($1, $2, $3, $4, 1000000, 100, $5) returning id`,
    [user, service, date, status, path],
  );
  return row!.id;
}

const find = (user: string | null, ids: string[]) =>
  db.as<Record<string, string>>(
    user,
    `select booking_id, booking_date::text, status, full_name
     from public.list_repeated_receipts($1)`,
    [ids],
  );

it("finds the other bookings with the same file, also of another customer", async () => {
  const first = await addBooking(ana, "2030-01-10", "same", "confirmed");
  const second = await addBooking(ana, "2030-01-11", "same", "cancelled");
  const third = await addBooking(eva, "2030-01-12", "same");
  const different = await addBooking(eva, "2030-01-13", "different");

  expect(await find(admin, [third, different])).toEqual([
    { booking_id: third, booking_date: "2030-01-11", status: "cancelled", full_name: "Ana Prueba" },
    { booking_id: third, booking_date: "2030-01-10", status: "confirmed", full_name: "Ana Prueba" },
  ]);
  expect((await find(admin, [first, second])).map(({ booking_id }) => booking_id).sort()).toEqual(
    [first, first, second, second].sort(),
  );
});

it("does not mix the files without a fingerprint, nor the ones that no booking uses", async () => {
  const unknown = await addBooking(ana, "2030-02-10", null);
  await addBooking(eva, "2030-02-11", null);
  const alone = await addBooking(ana, "2030-02-12", "alone");
  await db.query(
    `insert into storage.objects (bucket_id, name, metadata) values ('receipts', $1, '{"eTag": "\\"alone\\""}')`,
    [`${eva}/unused.pdf`],
  );
  expect(await find(admin, [unknown, alone])).toEqual([]);
  expect(await find(admin, [])).toEqual([]);
});

it("still finds it after the file of a cancelled booking is deleted", async () => {
  await addBooking(ana, "2030-04-10", "gone", "cancelled");
  await db.query(`delete from storage.objects where metadata ->> 'eTag' = '"gone"'`);
  const again = await addBooking(await db.createUser(), "2030-04-11", "gone");
  expect(await find(admin, [again])).toMatchObject([
    { booking_date: "2030-04-10", full_name: "Ana Prueba" },
  ]);
});

it("deletes the fingerprint with the data of the customer", async () => {
  const customer = await db.createUser();
  const id = await addBooking(customer, "2030-05-10", "erased", "cancelled");
  const other = await addBooking(await db.createUser(), "2030-05-11", "erased");
  const etag = async () =>
    (await db.query("select receipt_etag from public.bookings where id = $1", [id]))[0];
  expect(await etag()).toEqual({ receipt_etag: '"erased"' });
  await db.as(admin, "select public.erase_customer($1)", [customer]);
  expect(await etag()).toEqual({ receipt_etag: null });
  expect(await find(admin, [other])).toEqual([]);
});

it("only answers to admins", async () => {
  const id = await addBooking(ana, "2030-03-10", "private");
  await addBooking(eva, "2030-03-11", "private");
  await expect(find(ana, [id])).rejects.toThrow("not_allowed");
  await expect(find(null, [id])).rejects.toThrow(/permission denied/);
});
