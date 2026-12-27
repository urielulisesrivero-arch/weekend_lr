import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
});
afterAll(() => db.close());

const profile = async (id: string) =>
  (await db.query("select * from public.profiles where id = $1", [id]))[0];

describe("sign-up", () => {
  it("creates an active customer, even when the metadata asks for admin", async () => {
    const id = await db.createUser({ role: "admin" });
    expect(await profile(id)).toMatchObject({
      full_name: "Ana Prueba",
      phone: "+5491123456789",
      role: "customer",
      active: true,
    });
  });

  it.each([
    ["a missing last name", { full_name: "Ana" }],
    ["a missing phone", { phone: null }],
    ["a malformed phone", { phone: "1123" }],
    ["a missing birth date", { birth_date: null }],
  ])("rejects %s", async (_case, metadata) => {
    await expect(db.createUser(metadata)).rejects.toThrow();
  });
});

describe("another email in the account", () => {
  it("is copied to the profile of that person only", async () => {
    const id = await db.createUser();
    const other = await db.createUser();
    const before = await profile(other);
    await db.query("update auth.users set email = 'nuevo@example.com' where id = $1", [id]);
    expect(await profile(id)).toMatchObject({ email: "nuevo@example.com" });
    expect(await profile(other)).toEqual(before);
  });
});

describe("profile access", () => {
  it("shows customers only their own profile", async () => {
    const id = await db.createUser();
    await db.createUser();
    expect(await db.as(id, "select id from public.profiles")).toEqual([{ id }]);
  });

  it("shows admins every profile", async () => {
    const [{ total }] = (await db.query("select count(*)::int total from public.profiles")) as [
      { total: number },
    ];
    expect(await db.as(admin, "select id from public.profiles")).toHaveLength(total);
  });

  it("hides profiles from visitors", async () => {
    await expect(db.as(null, "select * from public.profiles")).rejects.toThrow(/permission denied/);
  });

  it("does not let customers promote themselves", async () => {
    const id = await db.createUser();
    await expect(
      db.as(id, "update public.profiles set role = 'admin' where id = $1", [id]),
    ).rejects.toThrow(/permission denied/);
    expect(await profile(id)).toMatchObject({ role: "customer" });
  });
});

describe("contact details", () => {
  it("lets customers correct their own phone only", async () => {
    const id = await db.createUser();
    const other = await db.createUser();
    await db.as(id, "select public.update_own_contact('Ana Nueva', '+5491187654321')");
    expect(await profile(id)).toMatchObject({ full_name: "Ana Nueva", phone: "+5491187654321" });
    expect(await profile(other)).toMatchObject({ phone: "+5491123456789" });
  });

  it("rejects visitors", async () => {
    await expect(
      db.as(null, "select public.update_own_contact('Ana Nueva', '+5491187654321')"),
    ).rejects.toThrow(/permission denied/);
  });
});

describe("birth date", () => {
  const setBirthDate = "select public.set_birth_date($1, $2)";

  it("can be corrected by an admin", async () => {
    const id = await db.createUser();
    await db.as(admin, setBirthDate, [id, "1999-02-28"]);
    expect(
      await db.query("select birth_date::text from public.profiles where id = $1", [id]),
    ).toEqual([{ birth_date: "1999-02-28" }]);
  });

  it("cannot be changed by the customer", async () => {
    const id = await db.createUser();
    await expect(db.as(id, setBirthDate, [id, "1999-02-28"])).rejects.toThrow("not_allowed");
    await expect(
      db.as(id, "update public.profiles set birth_date = '1999-02-28' where id = $1", [id]),
    ).rejects.toThrow(/permission denied/);
  });

  it.each(["2999-01-01", "1899-12-31", null])("cannot be %s", async (date) => {
    const id = await db.createUser();
    await expect(db.as(admin, setBirthDate, [id, date])).rejects.toThrow(/birth_date/);
  });
});

describe("deactivation", () => {
  const setActive = "select public.set_user_active($1, $2)";

  it("lets an admin deactivate and reactivate a customer", async () => {
    const id = await db.createUser();
    await db.as(admin, setActive, [id, false]);
    expect(await profile(id)).toMatchObject({ active: false });
    await expect(
      db.as(id, "select public.update_own_contact('Ana Nueva', '+5491187654321')"),
    ).rejects.toThrow("not_allowed");
    await db.as(admin, setActive, [id, true]);
    expect(await profile(id)).toMatchObject({ active: true });
  });

  it("does not let customers deactivate anyone", async () => {
    const id = await db.createUser();
    await expect(db.as(id, setActive, [admin, false])).rejects.toThrow("not_allowed");
    expect(await profile(admin)).toMatchObject({ active: true });
  });

  it("does not let admins lock themselves out", async () => {
    await expect(db.as(admin, setActive, [admin, false])).rejects.toThrow(
      "cannot_change_own_status",
    );
  });

  it("takes admin access away from a deactivated admin", async () => {
    const other = await db.createAdmin();
    await db.as(admin, setActive, [other, false]);
    expect(await db.as(other, "select id from public.profiles")).toEqual([{ id: other }]);
  });
});
