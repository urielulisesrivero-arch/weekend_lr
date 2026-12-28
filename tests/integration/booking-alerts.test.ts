import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  customer = await db.createUser();
});
afterAll(() => db.close());

const SET = "select public.set_booking_alerts($1)";
const wants = async (id: string) =>
  (await db.query("select booking_alerts from public.profiles where id = $1", [id]))[0]!
    .booking_alerts;

describe("alerts about new bookings", () => {
  it("start turned off, and each admin turns on only their own", async () => {
    const other = await db.createAdmin();
    expect(await wants(admin)).toBe(false);
    await db.as(admin, SET, [true]);
    expect(await wants(admin)).toBe(true);
    expect(await wants(other)).toBe(false);
    await db.as(admin, SET, [false]);
    expect(await wants(admin)).toBe(false);
  });

  it("are only for active admins", async () => {
    await expect(db.as(customer, SET, [true])).rejects.toThrow("not_allowed");
    await expect(db.as(null, SET, [true])).rejects.toThrow("permission denied");
    await expect(
      db.as(customer, "update public.profiles set booking_alerts = true"),
    ).rejects.toThrow("permission denied");
    const former = await db.createAdmin();
    await db.query("update public.profiles set active = false where id = $1", [former]);
    await expect(db.as(former, SET, [true])).rejects.toThrow("not_allowed");
  });
});
