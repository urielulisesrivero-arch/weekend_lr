import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RECEIPT_DAYS } from "@/features/payments/domain/receipt";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
let receipts = 0;

/**
 * A date counted from today. Two days ahead avoids time zone differences.
 * Moves one day further on Thursdays, because they give double points.
 */
function inDays(days: number): string {
  const date = new Date(Date.now() + days * 86_400_000);
  if (date.getUTCDay() === 4) return inDays(days + Math.sign(days));
  return date.toISOString().slice(0, 10);
}

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  // These tests book on any date. The opening days have their own tests.
  await db.query(
    `update public.opening_days set open = true, first_opens = '00:00', first_closes = '24:00',
     second_opens = null, second_closes = null`,
  );
  service = (
    await db.as<{ id: string }>(
      admin,
      `insert into public.services (name, price_cents, points)
       values ('Corte de prueba', 1000000, 100) returning id`,
    )
  )[0]!.id;
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

async function upload(userId: string, folder = userId) {
  const path = `${folder}/${++receipts}.pdf`;
  await db.as(userId, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    path,
  ]);
  return path;
}

async function book({
  user = customer,
  date = inDays(2),
  receipt = "",
  price = 1000000 as number | null,
  code = null as string | null,
} = {}) {
  const [row] = await db.as<{ id: string }>(
    user,
    "select public.create_booking($1, $2, $3, $4, $5) id",
    [service, date, receipt || (await upload(user)), price, code],
  );
  return row!.id;
}

const setStatus = (id: string, status: string, user = admin) =>
  db.as(user, "select public.set_booking_status($1, $2)", [id, status]);

/** Redeems a reward of half the price that costs these points. */
async function redeem(points: number, user = customer) {
  const [reward] = await db.query<{ id: string }>(
    "insert into public.rewards (points, discount_percent) values ($1, 50) returning id",
    [points],
  );
  const [row] = await db.as<{ code: string }>(
    user,
    "select public.redeem_reward($1, $2, 50) code",
    [reward!.id, points],
  );
  return row!.code;
}

async function balance(user = customer) {
  const [row] = await db.as<{ points: number }>(
    user,
    "select points from public.points_balances where customer_id = $1",
    [user],
  );
  return row?.points ?? 0;
}

async function earnPoints() {
  const id = await book();
  await setStatus(id, "confirmed");
  return id;
}

const statusOf = async (id: string) =>
  (await db.query("select status from public.bookings where id = $1", [id]))[0]?.status;
const redemption = async (code: string) =>
  (await db.query("select status from public.redemptions where code = $1", [code]))[0]?.status;

describe("creating a booking", () => {
  it("starts pending and gives no points", async () => {
    const id = await book();
    expect(await statusOf(id)).toBe("pending");
    expect(await balance()).toBe(0);
  });

  it("requires a receipt that was uploaded by the same customer", async () => {
    const other = await db.createUser();
    await expect(book({ receipt: `${customer}/missing.pdf` })).rejects.toThrow("receipt_required");
    await expect(book({ receipt: await upload(other) })).rejects.toThrow("receipt_required");
  });

  it("rejects a price that is not the current one, and the receipt can still be used", async () => {
    const receipt = await upload(customer);
    await expect(book({ receipt, price: 900000 })).rejects.toThrow("price_changed");
    await expect(book({ receipt, price: null })).rejects.toThrow("price_changed");
    await book({ receipt });
  });

  it("does not accept the same receipt twice", async () => {
    const receipt = await upload(customer);
    await book({ receipt });
    await expect(book({ receipt, date: inDays(5) })).rejects.toThrow(/receipt_path/);
  });

  it("accepts several customers on the same day", async () => {
    await book();
    await expect(book({ user: await db.createUser() })).resolves.toBeTruthy();
  });

  it("rejects past days", async () => {
    await expect(book({ date: inDays(-2) })).rejects.toThrow("booking_in_the_past");
  });

  it("rejects inactive services", async () => {
    await db.as(admin, "update public.services set active = false where id = $1", [service]);
    await expect(book()).rejects.toThrow("service_not_available");
    await db.as(admin, "update public.services set active = true where id = $1", [service]);
  });

  it("rejects deactivated customers", async () => {
    const receipt = await upload(customer);
    await db.as(admin, "select public.set_user_active($1, false)", [customer]);
    await expect(book({ receipt })).rejects.toThrow("not_allowed");
  });
});

describe("reviewing a booking", () => {
  it("gives points once when it is confirmed", async () => {
    const id = await earnPoints();
    expect(await balance()).toBe(100);
    await expect(setStatus(id, "confirmed")).rejects.toThrow("invalid_status_change");
    expect(await balance()).toBe(100);
  });

  it("gives no points when it is rejected", async () => {
    await setStatus(await book(), "rejected");
    expect(await balance()).toBe(0);
  });

  it.each(["no_show", "cancelled"])("takes back only its own points on %s", async (status) => {
    const id = await earnPoints();
    await setStatus(await book({ date: inDays(3) }), "confirmed");
    await setStatus(id, status);
    expect(await balance()).toBe(100);
    expect(await statusOf(id)).toBe(status);
  });

  it.each(["no_show", "cancelled"])("returns points redeemed for it on %s", async (status) => {
    await earnPoints();
    const code = await redeem(80);
    const next = await book({ date: inDays(3), code, price: 500000 });
    await setStatus(next, "confirmed");
    expect(await balance()).toBe(120);
    await setStatus(next, status);
    expect(await balance()).toBe(100);
    expect(await redemption(code)).toBe("refunded");
  });

  it.each(["no_show", "cancelled"])(
    "annuls an unused code when its points are taken back on %s",
    async (status) => {
      const id = await earnPoints();
      await setStatus(await book({ date: inDays(3) }), "confirmed");
      const code = await redeem(150);
      await setStatus(id, status);
      expect(await redemption(code)).toBe("refunded");
      expect(await balance()).toBe(100);
    },
  );

  it("annuls only the latest codes that the points no longer cover", async () => {
    const id = await earnPoints();
    await setStatus(await book({ date: inDays(3) }), "confirmed");
    const codes = [await redeem(60), await redeem(50), await redeem(70)];
    await setStatus(id, "cancelled");
    expect(await Promise.all(codes.map(redemption))).toEqual(["active", "refunded", "refunded"]);
    expect(await balance()).toBe(40);
  });

  it("keeps a code that the remaining points still cover", async () => {
    const id = await earnPoints();
    await setStatus(await book({ date: inDays(3) }), "confirmed");
    const code = await redeem(100);
    await setStatus(id, "cancelled");
    expect(await redemption(code)).toBe("active");
    expect(await balance()).toBe(0);
  });

  it("keeps a code already used for another booking, and the points are owed", async () => {
    const id = await earnPoints();
    const code = await redeem(100);
    await book({ date: inDays(3), code, price: 500000 });
    await setStatus(id, "cancelled");
    expect(await redemption(code)).toBe("used");
    expect(await balance()).toBe(-100);
  });

  it("returns redeemed points when the transfer is rejected", async () => {
    await earnPoints();
    const code = await redeem(80);
    const next = await book({ date: inDays(3), code, price: 500000 });
    await setStatus(next, "rejected");
    expect(await balance()).toBe(100);
  });

  it("is reserved for admins", async () => {
    const id = await book();
    await expect(setStatus(id, "confirmed", customer)).rejects.toThrow("not_allowed");
    expect(await statusOf(id)).toBe("pending");
  });

  it("keeps the original price when the service changes", async () => {
    const id = await book();
    await db.as(admin, "update public.services set price_cents = 2000000 where id = $1", [service]);
    const [row] = await db.query("select price_cents from public.bookings where id = $1", [id]);
    expect(row).toEqual({ price_cents: 1_000_000 });
    await db.as(admin, "update public.services set price_cents = 1000000 where id = $1", [service]);
  });
});

describe("redeeming points", () => {
  it("creates unique codes of five characters that are not mistaken for others", async () => {
    await earnPoints();
    const codes = new Set<string>();
    for (let i = 0; i < 50; i++) codes.add(await redeem(1));
    expect(codes.size).toBe(50);
    // Said out loud or written by hand, O is like 0, and B is like V and 8.
    for (const code of codes) expect(code).toMatch(/^[AC-HJKMNP-RTUWXY34679]{5}$/);
    expect(await balance()).toBe(50);
  });

  it("does not spend more than the balance", async () => {
    await earnPoints();
    await expect(redeem(101)).rejects.toThrow("not_enough_points");
    expect(await balance()).toBe(100);
  });

  it("lets an admin check a code and use it once", async () => {
    await earnPoints();
    const code = await redeem(100);
    expect(
      await db.as(admin, "select points, status from public.redemptions where code = $1", [code]),
    ).toEqual([{ points: 100, status: "active" }]);
    await db.as(admin, "select public.use_redemption($1)", [code.toLowerCase()]);
    expect(await redemption(code)).toBe("used");
    await expect(db.as(admin, "select public.use_redemption($1)", [code])).rejects.toThrow(
      "redemption_not_active",
    );
    await expect(db.as(admin, "select public.refund_redemption($1)", [code])).rejects.toThrow(
      "redemption_not_active",
    );
  });

  it("lets an admin return the points of an unused code once", async () => {
    await earnPoints();
    const code = await redeem(100);
    await db.as(admin, "select public.refund_redemption($1)", [code]);
    expect(await balance()).toBe(100);
    await expect(db.as(admin, "select public.refund_redemption($1)", [code])).rejects.toThrow(
      "redemption_not_active",
    );
  });

  it.each(["use_redemption", "refund_redemption"])("reserves %s for admins", async (name) => {
    await earnPoints();
    const code = await redeem(100);
    await expect(db.as(customer, `select public.${name}($1)`, [code])).rejects.toThrow(
      "not_allowed",
    );
    expect(await redemption(code)).toBe("active");
  });
});

describe("the receipts that no booking uses", () => {
  const age = (path: string, time: string) =>
    db.query("update storage.objects set created_at = now() - $2::interval where name = $1", [
      path,
      time,
    ]);
  const unused = async () =>
    (await db.query<{ path: string }>("select path from public.list_unused_receipts()")).map(
      ({ path }) => path,
    );

  it("are listed after a day", async () => {
    const old = await upload(customer);
    const recent = await upload(customer);
    await age(old, "26 hours");
    await age(recent, "24 hours");
    expect(await unused()).toContain(old);
    expect(await unused()).not.toContain(recent);
  });

  it.each(["pending", "confirmed", "no_show"])(
    "never include the one of a %s booking",
    async (status) => {
      const receipt = await upload(customer);
      const id = await book({ receipt });
      await db.query(
        "update public.bookings set status = $2, reviewed_at = now() - interval '1 year' where id = $1",
        [id, status],
      );
      await age(receipt, "1 year");
      expect(await unused()).not.toContain(receipt);
    },
  );

  it.each(["cancelled", "rejected"])(
    `include the one of a %s booking after ${RECEIPT_DAYS} days`,
    async (status) => {
      const receipt = await upload(customer);
      const id = await book({ receipt });
      await db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);
      await age(receipt, "1 year");
      const since = (time: string) =>
        db.query("update public.bookings set reviewed_at = now() - $2::interval where id = $1", [
          id,
          time,
        ]);
      expect(await unused()).not.toContain(receipt);
      await since(`${RECEIPT_DAYS} days -1 minute`);
      expect(await unused()).not.toContain(receipt);
      await since(`${RECEIPT_DAYS} days 1 minute`);
      expect(await unused()).toContain(receipt);
    },
  );

  it("cannot be booked when they are about to be deleted", async () => {
    const receipt = await upload(customer);
    await age(receipt, "24 hours 1 minute");
    await expect(book({ receipt })).rejects.toThrow("receipt_required");
    await age(receipt, "23 hours");
    await book({ receipt });
  });

  it("can only be listed by the server, and nobody else deletes files", async () => {
    const receipt = await upload(customer);
    const other = await db.createUser();
    for (const user of [customer, other, admin, null]) {
      await expect(db.as(user, "select public.list_unused_receipts()")).rejects.toThrow(
        /permission denied/,
      );
      const deleted = await db.as(user, "delete from storage.objects returning name");
      expect(deleted).toEqual([]);
    }
    expect(await db.query("select 1 from storage.objects where name = $1", [receipt])).toHaveLength(
      1,
    );
  });
});

describe("data access", () => {
  it("hides bookings, points, codes, and receipts from other customers", async () => {
    await earnPoints();
    await redeem(10);
    const other = await db.createUser();
    for (const table of [
      "public.bookings",
      "public.redemptions",
      "public.point_movements",
      "public.points_balances",
      "storage.objects",
    ]) {
      expect(await db.as(other, `select * from ${table}`), table).toEqual([]);
      expect(await db.as(customer, `select * from ${table}`), table).not.toEqual([]);
      expect(await db.as(admin, `select * from ${table}`), table).not.toEqual([]);
    }
  });

  it("does not let customers upload into another customer's folder", async () => {
    await expect(upload(customer, admin)).rejects.toThrow(/row-level security/);
  });

  it("does not let customers write points or bookings directly", async () => {
    const id = await book();
    await expect(
      db.as(customer, "update public.bookings set status = 'confirmed' where id = $1", [id]),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.as(
        customer,
        `insert into public.point_movements (customer_id, kind, points, booking_id)
         values ($1, 'booking_earned', 999, $2)`,
        [customer, id],
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("starts with the services of the shop", async () => {
    expect(
      await db.as(
        null,
        "select name, price_cents, points from public.services where id <> $1 order by price_cents",
        [service],
      ),
    ).toEqual([
      { name: "Barba", price_cents: 1_000_000, points: 100 },
      { name: "Corte", price_cents: 1_500_000, points: 100 },
      { name: "Corte y barba", price_cents: 1_700_000, points: 100 },
    ]);
  });

  it("does not let customers add services", async () => {
    await expect(
      db.as(
        customer,
        "insert into public.services (name, price_cents, points) values ('Gratis', 1, 9999)",
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("does not let customers change prices", async () => {
    await db.as(customer, "update public.services set price_cents = 1 where id = $1", [service]);
    const [row] = await db.query("select price_cents from public.services where id = $1", [
      service,
    ]);
    expect(row).toEqual({ price_cents: 1_000_000 });
  });
});
