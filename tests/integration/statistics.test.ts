import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Statistics } from "@/features/statistics/server/get-statistics";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
let receipts = 0;

async function addBooking(date: string, price: number, status = "confirmed") {
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings
       (customer_id, service_id, booking_date, status, price_cents, points, receipt_path)
     values ($1, $2, $3, $4, $5, 0, $6) returning id`,
    [customer, service, date, status, price, `${customer}/${++receipts}.pdf`],
  );
  return row!.id;
}

const addRedemption = (createdAt: string, points: number, status = "active") =>
  db.query(
    `insert into public.redemptions (customer_id, code, points, discount_percent, status, created_at)
     values ($1, $2, $3, 20, $4, $5)`,
    [customer, `T${String(++receipts).padStart(4, "0")}`, points, status, createdAt],
  );

async function statistics(from: string | null, to: string | null, user = admin) {
  const [row] = await db.as<{ data: Statistics }>(
    user,
    "select public.get_statistics($1, $2) data",
    [from, to],
  );
  return row!.data;
}

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  customer = await db.createUser();
  const [row] = await db.query<{ id: string }>(
    "select id from public.services where name = 'Corte'",
  );
  service = row!.id;
});
afterAll(() => db.close());

describe("sales", () => {
  it("adds up the paid bookings of the period, and ranks its days", async () => {
    // Just outside the period.
    await addBooking("2026-02-28", 9_000_000);
    await addBooking("2026-04-01", 9_000_000);
    // Sunday, with a missed booking.
    await addBooking("2026-03-01", 1_000_000);
    await addBooking("2026-03-01", 500_000, "no_show");
    // Two Thursdays. The first one has fewer bookings, but sold more.
    await addBooking("2026-03-05", 1_700_000);
    await addBooking("2026-03-12", 700_000);
    await addBooking("2026-03-12", 700_000);
    await addBooking("2026-03-31", 100_000);
    for (const status of ["pending", "rejected", "cancelled"]) {
      await addBooking("2026-03-12", 9_000_000, status);
    }

    expect(await statistics("2026-03-01", "2026-03-31")).toEqual({
      bookings: 6,
      total_cents: 4_700_000,
      points_redeemed: 0,
      best_days: [
        { booking_date: "2026-03-05", bookings: 1, total_cents: 1_700_000 },
        { booking_date: "2026-03-01", bookings: 2, total_cents: 1_500_000 },
        { booking_date: "2026-03-12", bookings: 2, total_cents: 1_400_000 },
        { booking_date: "2026-03-31", bookings: 1, total_cents: 100_000 },
      ],
      weekdays: [
        { weekday: 1, bookings: 0, total_cents: 0 },
        { weekday: 2, bookings: 1, total_cents: 100_000 },
        { weekday: 3, bookings: 0, total_cents: 0 },
        { weekday: 4, bookings: 3, total_cents: 3_100_000 },
        { weekday: 5, bookings: 0, total_cents: 0 },
        { weekday: 6, bookings: 0, total_cents: 0 },
        { weekday: 7, bookings: 2, total_cents: 1_500_000 },
      ],
    });
  });

  it("follows a booking as its status changes", async () => {
    const id = await addBooking("2025-06-10", 1_500_000, "pending");
    const total = async () => (await statistics("2025-06-10", "2025-06-10")).total_cents;
    expect(await total()).toBe(0);
    await db.as(admin, "select public.set_booking_status($1, 'confirmed')", [id]);
    expect(await total()).toBe(1_500_000);
    await db.as(admin, "select public.set_booking_status($1, 'cancelled')", [id]);
    expect(await total()).toBe(0);
  });

  it("lists ten days, but adds up all of them, even above the limit of an integer", async () => {
    for (let day = 1; day <= 12; day++) {
      await addBooking(`2025-08-${String(day).padStart(2, "0")}`, 1_000_000_000 + day);
    }
    const { best_days, total_cents, bookings } = await statistics("2025-08-01", "2025-08-31");
    expect(best_days).toHaveLength(10);
    expect(best_days[0]).toMatchObject({ booking_date: "2025-08-12" });
    expect(best_days[9]).toMatchObject({ booking_date: "2025-08-03" });
    expect({ total_cents, bookings }).toEqual({ total_cents: 12_000_000_078, bookings: 12 });
  });

  it("gives zeros without sales", async () => {
    const result = await statistics("2024-01-01", "2024-01-31");
    expect(result).toMatchObject({
      bookings: 0,
      total_cents: 0,
      points_redeemed: 0,
      best_days: [],
    });
    expect(result.weekdays).toHaveLength(7);
  });
});

it("adds up the redeemed points by the day in the shop, without the refunded ones", async () => {
  // Midnight in Argentina is 03:00 UTC.
  await addRedemption("2025-10-01T02:59:59Z", 1000);
  await addRedemption("2025-10-01T03:00:00Z", 400);
  await addRedemption("2025-11-01T02:59:59Z", 600, "used");
  await addRedemption("2025-11-01T03:00:00Z", 1000);
  await addRedemption("2025-10-15T12:00:00Z", 800, "refunded");
  expect((await statistics("2025-10-01", "2025-10-31")).points_redeemed).toBe(1000);
});

describe("access", () => {
  it("is only for active admins", async () => {
    await expect(statistics("2026-03-01", "2026-03-31", customer)).rejects.toThrow("not_allowed");
    const other = await db.createAdmin();
    await db.as(admin, "select public.set_user_active($1, false)", [other]);
    await expect(statistics("2026-03-01", "2026-03-31", other)).rejects.toThrow("not_allowed");
    await expect(
      db.as(null, "select public.get_statistics('2026-03-01', '2026-03-31')"),
    ).rejects.toThrow(/permission denied/);
  });

  it.each([
    ["2026-03-02", "2026-03-01"],
    [null, "2026-03-01"],
    ["2026-03-01", null],
  ])("refuses the period from %s to %s", async (from, to) => {
    await expect(statistics(from, to)).rejects.toThrow("invalid_period");
  });
});
