import { afterAll, beforeAll, expect, it } from "vitest";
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

const isAdmin = async (user: string, aal: "aal1" | "aal2") => {
  const [row] = await db.as<{ yes: boolean }>(user, "select private.is_admin() yes", [], aal);
  return row!.yes;
};

it("gives the permissions of an admin only after the second step", async () => {
  expect(await isAdmin(admin, "aal1")).toBe(false);
  expect(await isAdmin(admin, "aal2")).toBe(true);
});

it("never makes an admin of a customer with a second step", async () => {
  expect(await isAdmin(customer, "aal2")).toBe(false);
});

it("takes a session that does not say its level as one without the second step", async () => {
  const [row] = await db.query<{ yes: boolean }>(
    `select private.is_admin() yes from
       (select set_config('request.jwt.claim.sub', $1, false),
               set_config('request.jwt.claims', '{}', false)) settings`,
    [admin],
  );
  expect(row!.yes).toBe(false);
});

it("shows an admin without the second step only their own data", async () => {
  const profiles = await db.as(admin, "select id from public.profiles", [], "aal1");
  expect(profiles).toEqual([{ id: admin }]);
  expect(await db.as(admin, "select id from public.settings_changes", [], "aal1")).toEqual([]);
});

it("does not let an admin without the second step change anything of the shop", async () => {
  await db.as(admin, "update public.shop_settings set transfer_alias = 'otro.alias'", [], "aal1");
  const [settings] = await db.query("select transfer_alias from public.shop_settings");
  expect(settings).not.toEqual({ transfer_alias: "otro.alias" });
  for (const call of [
    `public.set_user_active('${customer}', false)`,
    "public.set_booking_alerts(true)",
  ]) {
    await expect(db.as(admin, `select ${call}`, [], "aal1"), call).rejects.toThrow("not_allowed");
    await db.as(admin, `select ${call}`);
  }
});
