import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_PENDING } from "@/features/bookings/domain/booking";
import { MAX_UNCONFIRMED_RECEIPTS, MAX_UNUSED_RECEIPTS } from "@/features/payments/domain/receipt";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
let tomorrow: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  const [row] = await db.query<{ id: string; tomorrow: string }>(
    `select id, (private.shop_now()::date + 1)::text as tomorrow
     from public.services where name = 'Corte'`,
  );
  service = row!.id;
  tomorrow = row!.tomorrow;
  await db.query(
    "update public.opening_days set open = true, first_opens = '00:00', first_closes = '23:59', second_opens = null, second_closes = null",
  );
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

async function upload(user = customer) {
  const path = `${user}/${++receipts}.pdf`;
  await db.as(user, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    path,
  ]);
  return path;
}

async function book(user = customer) {
  const [row] = await db.as<{ id: string }>(
    user,
    `select public.create_booking($1, $3, $2,
       (select price_cents from public.services where id = $1)) id`,
    [service, await upload(user), tomorrow],
  );
  return row!.id;
}

const times = async <Result>(count: number, action: () => Promise<Result>) => {
  const results: Result[] = [];
  for (let index = 0; index < count; index++) results.push(await action());
  return results;
};

describe("the receipts without a booking", () => {
  it("have a limit for each customer", async () => {
    await times(MAX_UNUSED_RECEIPTS, () => upload());
    // Storage only passes on the code.
    await expect(upload()).rejects.toMatchObject({ message: "too_many_receipts", code: "WR001" });
    await upload(await db.createUser());
  });

  it("do not count once a booking uses them, or once they are deleted", async () => {
    const [first] = await times(MAX_UNUSED_RECEIPTS - 1, () => upload());
    await book();
    await upload();
    await expect(upload()).rejects.toThrow("too_many_receipts");
    await db.query("delete from storage.objects where name = $1", [first]);
    await upload();
  });

  it("have no limit while a backup is restored, before the accounts are there", async () => {
    await times(MAX_UNUSED_RECEIPTS + 1, () =>
      db.query("insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
        `00000000-0000-4000-8000-000000000000/${++receipts}.pdf`,
      ]),
    );
  });

  it("do not limit the photos of the news", async () => {
    await times(MAX_UNUSED_RECEIPTS + 1, () =>
      db.as(
        admin,
        "insert into storage.objects (bucket_id, name) values ('news', gen_random_uuid() || '.jpg')",
      ),
    );
  });
});

describe("the receipts of bookings without a confirmed payment", () => {
  const cancel = (id: string) => db.as(customer, "select public.cancel_booking($1)", [id]);
  const bookAndCancel = async () => cancel(await book());

  it("have a limit, so booking and cancelling does not fill the storage", async () => {
    await times(MAX_UNCONFIRMED_RECEIPTS, bookAndCancel);
    await expect(upload()).rejects.toMatchObject({
      message: "too_many_unconfirmed_receipts",
      code: "WR002",
    });
    await book(await db.createUser());
  });

  it("count together with the ones that no booking uses", async () => {
    await times(MAX_UNCONFIRMED_RECEIPTS - 2, bookAndCancel);
    await times(2, () => upload());
    await expect(upload()).rejects.toThrow("too_many_unconfirmed_receipts");
  });

  it("count when the booking was rejected, or its day passed without an answer", async () => {
    await times(MAX_UNCONFIRMED_RECEIPTS - 2, bookAndCancel);
    await db.as(admin, "select public.set_booking_status($1, 'rejected')", [await book()]);
    const forgotten = await book();
    await db.query(
      "update public.bookings set booking_date = private.shop_now()::date - 1 where id = $1",
      [forgotten],
    );
    await expect(upload()).rejects.toThrow("too_many_unconfirmed_receipts");
  });

  it("do not count once an admin confirms the payment, also if it is cancelled later", async () => {
    await times(MAX_UNCONFIRMED_RECEIPTS - 1, bookAndCancel);
    const paid = await book();
    await expect(upload()).rejects.toThrow("too_many_unconfirmed_receipts");
    await db.as(admin, "select public.set_booking_status($1, 'confirmed')", [paid]);
    await cancel(paid);
    await upload();
  });

  it("do not count after 30 days", async () => {
    await times(MAX_UNCONFIRMED_RECEIPTS, bookAndCancel);
    await db.query(
      `update public.bookings set created_at = now() - interval '31 days'
       where id = (select id from public.bookings where customer_id = $1 limit 1)`,
      [customer],
    );
    await upload();
    await expect(upload()).rejects.toThrow("too_many_unconfirmed_receipts");
  });
});

describe("the pending bookings", () => {
  it("have a limit for each customer, until an admin reviews one", async () => {
    const [first, second] = await times(MAX_PENDING, () => book());
    await expect(book()).rejects.toThrow("too_many_pending");
    await book(await db.createUser());

    await db.as(admin, "select public.set_booking_status($1, 'confirmed')", [first]);
    await book();
    await expect(book()).rejects.toThrow("too_many_pending");
    await db.as(customer, "select public.cancel_booking($1)", [second]);
    await book();
  });

  it("do not count when their day passed", async () => {
    await times(MAX_PENDING, () => book());
    await db.query(
      "update public.bookings set booking_date = private.shop_now()::date - 1 where customer_id = $1",
      [customer],
    );
    await book();
  });
});
