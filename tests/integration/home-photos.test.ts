import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { HOME_PHOTO, MAX_HOME_PHOTOS } from "@/features/home-photos/domain/home-photo";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
});
afterAll(() => db.close());
beforeEach(async () => {
  await db.query("delete from public.home_photos");
  await db.query("delete from storage.objects");
});

const upload = (user: string | null, name: string) =>
  db.as(user, "insert into storage.objects (bucket_id, name) values ('home', $1)", [name]);
const save = (id: string, alt: string, user: string | null = admin) =>
  db.as(user, "select public.add_home_photo($1, $2)", [id, alt]);
async function add(alt: string) {
  const id = crypto.randomUUID();
  await upload(admin, `${id}.jpg`);
  await save(id, alt);
  return id;
}
const move = (id: string, earlier: boolean, user: string | null = admin) =>
  db.as(user, "select public.move_home_photo($1, $2)", [id, earlier]);
const order = async (user: string | null = null) =>
  (await db.as<{ alt: string }>(user, "select alt from public.home_photos order by position"))
    .map(({ alt }) => alt)
    .join();

it("everyone sees the photos in the order that the admin chose", async () => {
  const a = await add("a");
  const b = await add("b");
  const c = await add("c");
  expect(await order()).toBe("a,b,c");
  await move(c, true);
  expect(await order(await db.createUser())).toBe("a,c,b");
  await move(a, false);
  expect(await order()).toBe("c,a,b");
  // The first and the last one have nowhere to go.
  await move(c, true);
  await move(b, false);
  expect(await order()).toBe("c,a,b");
  // Also across the place of one that was deleted.
  await db.as(admin, "delete from public.home_photos where id = $1", [a]);
  await move(b, true);
  await add("d");
  expect(await order()).toBe("b,c,d");
  await expect(move(a, true)).rejects.toThrow("photo_not_found");
});

it("a photo needs its file and a description", async () => {
  await expect(save(crypto.randomUUID(), "a")).rejects.toThrow("photo_missing");
  await expect(add(" ")).rejects.toThrow("home_photos_alt_check");
  await expect(add("a".repeat(201))).rejects.toThrow("home_photos_alt_check");
  await add("a".repeat(200));
});

it("there is a limit of photos, and of what each one weighs", async () => {
  for (let i = 0; i < MAX_HOME_PHOTOS; i++) await add(`${i}`);
  await expect(add("one more")).rejects.toThrow("too_many_photos");
  await db.as(admin, "delete from public.home_photos where alt = '0'");
  await add("one more");
  expect(await db.query("select * from storage.buckets where id = 'home'")).toEqual([
    {
      id: "home",
      name: "home",
      public: true,
      file_size_limit: HOME_PHOTO.maxBytes,
      allowed_mime_types: ["image/jpeg"],
    },
  ]);
});

it("only admins add, move, and delete them", async () => {
  const id = await add("a");
  await add("b");
  const other = crypto.randomUUID();
  for (const name of ["foto.jpg", `a/${other}.jpg`, `${other}.html`]) {
    await expect(upload(admin, name)).rejects.toThrow("row-level security");
  }
  const files = () => db.query("select name from storage.objects order by name");
  const before = await files();
  const deleteFiles = "delete from storage.objects where bucket_id = 'home' returning name";
  const customer = await db.createUser();
  for (const user of [customer, null]) {
    await expect(upload(user, `${other}.jpg`)).rejects.toThrow("row-level security");
    const refusal = user ? "not_allowed" : "permission denied";
    await expect(save(id, "x", user)).rejects.toThrow(refusal);
    await expect(move(id, false, user)).rejects.toThrow(refusal);
    expect(await db.as(user, "select name from storage.objects")).toEqual([]);
    expect(await db.as(user, deleteFiles)).toEqual([]);
  }
  expect(await db.as(customer, "delete from public.home_photos returning id")).toEqual([]);
  await expect(db.as(null, "delete from public.home_photos")).rejects.toThrow("permission denied");
  // An admin who did not do the second step to sign in cannot either.
  await expect(
    db.as(admin, "select public.move_home_photo($1, false)", [id], "aal1"),
  ).rejects.toThrow("not_allowed");
  expect(await db.as(admin, deleteFiles, [], "aal1")).toEqual([]);
  expect(await order()).toBe("a,b");
  expect(await files()).toEqual(before);

  expect(await db.as(admin, deleteFiles)).toHaveLength(2);
});
