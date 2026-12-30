import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;

beforeAll(async () => {
  db = await createDatabase();
});
beforeEach(async () => {
  admin = await db.createAdmin();
  customer = await db.createUser();
  await db.query("delete from public.admin_changes");
});
afterAll(() => db.close());

const list = (user = admin) =>
  db.as(
    user,
    `select changed_by, item, action, item_name, account_id, field, old_value, new_value
     from public.admin_changes order by field`,
  );
const nothing = {
  item_name: null,
  account_id: null,
  field: null,
  old_value: null,
  new_value: null,
};

describe("the history of what the admins change", () => {
  it("starts empty, without the services and missions of the migrations", async () => {
    const fresh = await createDatabase();
    expect(await fresh.query("select * from public.admin_changes")).toEqual([]);
    await fresh.close();
  });

  it.each([
    {
      item: "service",
      insert: "public.services (name, price_cents, points) values ('Uno', 1500000, 100)",
      update: "public.services set name = 'Dos', price_cents = 1700000, points = 0, active = false",
      where: "name = 'Uno'",
      changes: [
        ["active", "true", "false"],
        ["name", "Uno", "Dos"],
        ["points", "100", "0"],
        ["price_cents", "1500000", "1700000"],
      ],
    },
    {
      item: "mission",
      insert: "public.missions (name, goal, points, period) values ('Uno', 3, 100, 'month')",
      update:
        "public.missions set name = 'Dos', goal = null, points = 50, period = 'once', active = false",
      where: "name = 'Uno'",
      changes: [
        ["active", "true", "false"],
        ["goal", "3", null],
        ["name", "Uno", "Dos"],
        ["period", "month", "once"],
        ["points", "100", "50"],
      ],
    },
  ])("has a new $item and each change of it", async ({ item, insert, update, where, changes }) => {
    await db.as(admin, `insert into ${insert}`);
    const row = { ...nothing, changed_by: admin, item, item_name: "Uno" };
    expect(await list()).toEqual([{ ...row, action: "added" }]);
    await db.query("delete from public.admin_changes");
    await db.as(admin, `update ${update} where ${where}`);
    expect(await list()).toEqual(
      changes.map(([field, old_value, new_value]) => ({
        ...row,
        action: "changed",
        field,
        old_value,
        new_value,
      })),
    );
  });

  it("has the changes of a benefit, with the points that it had", async () => {
    await db.as(
      admin,
      "update public.rewards set points = 450, discount_percent = 25 where points = 400",
    );
    const row = { ...nothing, changed_by: admin, item: "reward", action: "changed" };
    expect(await list()).toEqual([
      { ...row, item_name: "400", field: "discount_percent", old_value: "20", new_value: "25" },
      { ...row, item_name: "400", field: "points", old_value: "400", new_value: "450" },
    ]);
  });

  it("has the changes of an account, without its name", async () => {
    await db.as(admin, "select public.set_birth_date($1, '1999-01-02')", [customer]);
    await db.as(admin, "select public.set_user_active($1, false)", [customer]);
    const row = {
      ...nothing,
      changed_by: admin,
      item: "account",
      action: "changed",
      account_id: customer,
    };
    expect(await list()).toEqual([
      { ...row, field: "active", old_value: "true", new_value: "false" },
      { ...row, field: "birth_date", old_value: "2000-05-20", new_value: "1999-01-02" },
    ]);
  });

  it("says nothing when nothing changes, when it is refused, or when a customer does it", async () => {
    await db.as(admin, "update public.services set price_cents = price_cents");
    await expect(db.as(admin, "update public.services set price_cents = 0")).rejects.toThrow(
      /check constraint/,
    );
    await db.as(customer, "update public.services set price_cents = 100");
    await db.as(customer, "select public.update_own_contact('Otra Prueba', '+5491123456780')");
    await db.as(customer, "select public.set_own_news(true)");
    expect(await list()).toEqual([]);
  });

  it("says that an account was deleted, and forgets what it said about it", async () => {
    await db.as(admin, "select public.set_birth_date($1, '1999-01-02')", [customer]);
    await db.as(admin, "select public.erase_customer($1)", [customer]);
    expect(await list()).toEqual([
      { ...nothing, changed_by: admin, item: "account", action: "deleted" },
    ]);
  });

  it("has the changes made outside the site, without who made them", async () => {
    await db.query("update public.services set points = points + 1 where name = 'Corte'");
    await db.query("delete from auth.users where id = $1", [customer]);
    expect(await list()).toMatchObject([
      { changed_by: null, item: "service", item_name: "Corte" },
      { changed_by: null, item: "account", action: "deleted" },
    ]);
  });

  it("stays when the account of who made it is deleted", async () => {
    const former = await db.createAdmin();
    await db.as(former, "update public.services set points = points + 1 where name = 'Corte'");
    await db.query("delete from auth.users where id = $1", [former]);
    expect(await list()).toMatchObject([
      { changed_by: null, item: "service", field: "points" },
      { changed_by: null, item: "account", action: "deleted" },
    ]);
  });

  it("is only for admins who did the second step", async () => {
    await db.as(admin, "update public.services set points = points + 1 where name = 'Corte'");
    const all = "select id from public.admin_changes";
    expect(await db.as(admin, all)).toHaveLength(1);
    expect(await db.as(admin, all, [], "aal1")).toEqual([]);
    expect(await db.as(customer, all)).toEqual([]);
    await expect(db.as(null, all)).rejects.toThrow("permission denied");
  });

  it("cannot be written, changed, or deleted, not even with the secret key", async () => {
    await db.as(admin, "update public.services set points = points + 1 where name = 'Corte'");
    const before = await db.query("select * from public.admin_changes");
    for (const sql of [
      "update public.admin_changes set old_value = 'x'",
      "delete from public.admin_changes",
      "truncate public.admin_changes",
      "insert into public.admin_changes (item, action) values ('service', 'added')",
      "select private.save_admin_changes()",
    ]) {
      await expect(db.as(admin, sql), sql).rejects.toThrow("permission denied");
      await db.query("set role service_role");
      await expect(db.query(sql), sql).rejects.toThrow("permission denied");
      await db.query("reset role");
    }
    expect(await db.query("select * from public.admin_changes")).toEqual(before);
  });
});
