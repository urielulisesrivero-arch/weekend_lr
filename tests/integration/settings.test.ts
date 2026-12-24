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

const change = (userId: string | null, changes: string) =>
  db.as(userId, `update public.shop_settings set ${changes} returning id`);

describe("shop settings", () => {
  it("start empty, because the real values are loaded from the panel", async () => {
    expect(await db.query("select * from public.shop_settings")).toEqual([
      {
        id: true,
        transfer_alias: "",
        cvu: "",
        account_holder: "",
        mercado_pago_url: "",
        whatsapp: "",
      },
    ]);
  });

  it("lets an admin change them, and customers see the new values", async () => {
    await change(admin, "transfer_alias = 'alias.de.prueba', whatsapp = '+5491123456789'");
    expect(
      await db.as(customer, "select transfer_alias, whatsapp from public.shop_settings"),
    ).toEqual([{ transfer_alias: "alias.de.prueba", whatsapp: "+5491123456789" }]);
  });

  it("does not let customers or visitors change them", async () => {
    expect(await change(customer, "transfer_alias = 'otro.alias'")).toEqual([]);
    await expect(change(null, "transfer_alias = 'otro.alias'")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("does not let a deactivated admin change them", async () => {
    const former = await db.createAdmin();
    await db.query("update public.profiles set active = false where id = $1", [former]);
    expect(await change(former, "transfer_alias = 'otro.alias'")).toEqual([]);
  });

  it("shows visitors the WhatsApp number, but not the payment details", async () => {
    expect(await db.as(null, "select whatsapp from public.shop_settings")).toHaveLength(1);
    for (const column of ["transfer_alias", "cvu", "account_holder", "mercado_pago_url"]) {
      await expect(db.as(null, `select ${column} from public.shop_settings`)).rejects.toThrow(
        /permission denied/,
      );
    }
  });

  it("keeps exactly one row", async () => {
    await expect(db.as(admin, "delete from public.shop_settings")).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.query("insert into public.shop_settings default values")).rejects.toThrow(
      /shop_settings_pkey/,
    );
  });

  it.each([
    "transfer_alias = 'corto'",
    "cvu = '123'",
    "mercado_pago_url = 'javascript:alert(1)'",
    "whatsapp = '11 2345-6789'",
  ])("refuses %s", async (changes) => {
    await expect(change(admin, changes)).rejects.toThrow(/check constraint/);
  });
});
