import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  customer = await db.createUser();
});
beforeEach(async () => {
  await db.query("update public.shop_settings set transfer_alias = '', whatsapp = ''");
  await db.query("delete from public.settings_changes");
});
afterAll(() => db.close());

const LIST =
  "select changed_by, field, old_value, new_value from public.settings_changes order by field";
const change = (user: string, changes: string) =>
  db.as(user, `update public.shop_settings set ${changes}`);

describe("the history of the payment and contact details", () => {
  it("keeps who changed each one, when, and what it said before", async () => {
    await change(admin, "transfer_alias = 'alias.viejo'");
    await db.query("delete from public.settings_changes");
    await change(admin, "transfer_alias = 'alias.nuevo', whatsapp = '+5491123456789', cvu = cvu");
    expect(await db.as(admin, LIST)).toEqual([
      {
        changed_by: admin,
        field: "transfer_alias",
        old_value: "alias.viejo",
        new_value: "alias.nuevo",
      },
      { changed_by: admin, field: "whatsapp", old_value: "", new_value: "+5491123456789" },
    ]);
    expect(
      await db.query("select 1 from public.settings_changes where changed_at <= now()"),
    ).toHaveLength(2);
  });

  it.each([
    ["transfer_alias", "alias.de.prueba"],
    ["cvu", "0000003100012345678907"],
    ["account_holder", "Ana Prueba"],
    ["mercado_pago_url", "https://mpago.la/prueba"],
    ["whatsapp", "+5491123456789"],
  ])("has the changes of %s", async (field, value) => {
    await db.query(`update public.shop_settings set ${field} = ''`);
    await db.query("delete from public.settings_changes");
    await change(admin, `${field} = '${value}'`);
    expect(await db.as(admin, LIST)).toEqual([
      { changed_by: admin, field, old_value: "", new_value: value },
    ]);
  });

  it("says nothing when nothing changes, or when the change is refused", async () => {
    await change(admin, "transfer_alias = transfer_alias");
    await change(customer, "transfer_alias = 'otro.alias'");
    await expect(change(admin, "transfer_alias = 'corto'")).rejects.toThrow(/check constraint/);
    expect(await db.query(LIST)).toEqual([]);
  });

  it("has the changes made outside the site, without who made them", async () => {
    await db.query("update public.shop_settings set transfer_alias = 'alias.nuevo'");
    expect(await db.query(LIST)).toMatchObject([{ changed_by: null, new_value: "alias.nuevo" }]);
  });

  it("is only for admins", async () => {
    await change(admin, "transfer_alias = 'alias.nuevo'");
    expect(await db.as(customer, LIST)).toEqual([]);
    await expect(db.as(null, LIST)).rejects.toThrow("permission denied");
  });

  it("cannot be written, changed, or deleted, not even with the secret key", async () => {
    await change(admin, "transfer_alias = 'alias.nuevo'");
    const before = await db.query("select * from public.settings_changes");
    for (const sql of [
      "update public.settings_changes set old_value = 'x'",
      "delete from public.settings_changes",
      "truncate public.settings_changes",
      "insert into public.settings_changes (field, old_value, new_value) values ('cvu', 'x', 'y')",
    ]) {
      await expect(db.as(admin, sql), sql).rejects.toThrow("permission denied");
      await db.query("set role service_role");
      await expect(db.query(sql), sql).rejects.toThrow("permission denied");
      await db.query("reset role");
    }
    expect(await db.query("select * from public.settings_changes")).toEqual(before);
  });

  it("stays when the account of who made it is deleted", async () => {
    const former = await db.createAdmin();
    await change(former, "transfer_alias = 'alias.nuevo'");
    await db.query("delete from auth.users where id = $1", [former]);
    expect(await db.query(LIST)).toMatchObject([{ changed_by: null, new_value: "alias.nuevo" }]);
  });
});
