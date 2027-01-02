import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { BARBER_PHOTO, MAX_BARBERS } from "@/features/barbers/domain/barber";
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
beforeEach(async () => {
  await db.query("delete from public.barbers");
  await db.query("delete from storage.objects");
});

type Fields = {
  id?: string | null;
  name?: string;
  specialty?: string | null;
  hours?: string | null;
  since?: number | null;
  bio?: string | null;
  instagram?: string | null;
  changePhoto?: boolean;
  photo?: string | null;
};

/** Returns the photo that nobody uses now. */
async function save(fields: Fields, user: string | null = admin, aal?: "aal1") {
  const values = { id: null, name: "Lucas", specialty: null, since: null, bio: null };
  const all = {
    ...values,
    hours: null,
    instagram: null,
    changePhoto: false,
    photo: null,
    ...fields,
  };
  const [row] = await db.as<{ unused: string | null }>(
    user,
    "select public.save_barber($1, $2, $3, $4, $5, $6, $7, $8, $9) as unused",
    [
      all.id,
      all.name,
      all.specialty,
      all.since,
      all.bio,
      all.instagram,
      all.changePhoto,
      all.photo,
      all.hours,
    ],
    aal,
  );
  return row!.unused;
}
const upload = (user: string | null, name: string) =>
  db.as(user, "insert into storage.objects (bucket_id, name) values ('barbers', $1)", [name]);
async function uploadPhoto() {
  const id = crypto.randomUUID();
  await upload(admin, `${id}.jpg`);
  return id;
}
async function add(name: string, photo: string | null = null) {
  await save({ name, photo, changePhoto: photo !== null });
  const [row] = await db.query<{ id: string }>("select id from public.barbers where name = $1", [
    name,
  ]);
  return row!.id;
}
const move = (id: string, earlier: boolean, user: string | null = admin) =>
  db.as(user, "select public.move_barber($1, $2)", [id, earlier]);
const setVisible = (id: string, visible: boolean, user: string | null = admin) =>
  db.as(user, "update public.barbers set visible = $2 where id = $1 returning id", [id, visible]);
const names = async (user: string | null = null) =>
  (await db.as<{ name: string }>(user, "select name from public.barbers order by position"))
    .map(({ name }) => name)
    .join();

it("everyone sees the barbers in the order that the admin chose, without the hidden ones", async () => {
  const a = await add("a");
  await add("b");
  const c = await add("c");
  await move(c, true);
  expect(await names()).toBe("a,c,b");
  // The first one has nowhere to go.
  await move(a, true);
  expect(await names(customer)).toBe("a,c,b");

  await setVisible(c, false);
  expect(await names()).toBe("a,b");
  expect(await names(customer)).toBe("a,b");
  expect(await names(admin)).toBe("a,c,b");
  await setVisible(c, true);
  expect(await names()).toBe("a,c,b");

  await db.as(admin, "delete from public.barbers where id = $1", [a]);
  await add("d");
  expect(await names()).toBe("c,b,d");
  await expect(move(a, true)).rejects.toThrow("barber_not_found");
});

it("changes everything but the place, and says which photo is no longer used", async () => {
  const [first, second] = [await uploadPhoto(), await uploadPhoto()];
  const id = await add("a", first);
  await add("b");
  const facts = {
    specialty: "Barba",
    hours: "Sábados",
    since: 2015,
    bio: "Uno\nDos",
    instagram: "a.b_1",
  };
  // Without a change of photo, the one that it has stays.
  expect(await save({ id, name: "z", ...facts })).toBeNull();
  const read = async () =>
    (
      await db.query(
        "select name, specialty, hours, since_year, bio, instagram, photo_id from public.barbers where id = $1",
        [id],
      )
    )[0];
  const { since, ...rest } = facts;
  expect(await read()).toEqual({ name: "z", ...rest, since_year: since, photo_id: first });
  expect(await names()).toBe("z,b");

  expect(await save({ id, changePhoto: true, photo: second })).toBe(first);
  // Sent twice, the photo in use is not one to delete.
  expect(await save({ id, changePhoto: true, photo: second })).toBeNull();
  expect(await save({ id, changePhoto: true })).toBe(second);
  expect(await read()).toMatchObject({ photo_id: null, specialty: null, hours: null });

  await expect(save({ id: crypto.randomUUID() })).rejects.toThrow("barber_not_found");
  await expect(save({ changePhoto: true, photo: crypto.randomUUID() })).rejects.toThrow(
    "photo_missing",
  );
});

it("refuses what the page would not send", async () => {
  for (const [column, fields] of [
    ["name", { name: " " }],
    ["name", { name: "a".repeat(61) }],
    ["specialty", { specialty: "a".repeat(81) }],
    ["hours", { hours: " " }],
    ["hours", { hours: "a".repeat(121) }],
    ["since_year", { since: 1949 }],
    ["bio", { bio: "a".repeat(601) }],
    ["instagram", { instagram: "a/b" }],
    ["instagram", { instagram: "@a" }],
  ] as const) {
    await expect(save(fields), JSON.stringify(fields)).rejects.toThrow(`barbers_${column}_check`);
  }
});

it("the page that does not know the hours yet can still save a barber", async () => {
  await db.as(
    admin,
    `select public.save_barber(
      p_id => null, p_name => 'a', p_specialty => null, p_since_year => 2015, p_bio => null,
      p_instagram => null, p_change_photo => false, p_photo_id => null
    )`,
  );
  expect(await db.query("select name, since_year, hours from public.barbers")).toEqual([
    { name: "a", since_year: 2015, hours: null },
  ]);
});

it("there is a limit of barbers, and of what each photo weighs", async () => {
  for (let i = 0; i < MAX_BARBERS; i++) await add(`${i}`);
  await expect(add("one more")).rejects.toThrow("too_many_barbers");
  expect(await db.query("select * from storage.buckets where id = 'barbers'")).toEqual([
    {
      id: "barbers",
      name: "barbers",
      public: true,
      file_size_limit: BARBER_PHOTO.maxBytes,
      allowed_mime_types: ["image/jpeg"],
    },
  ]);
});

it("only admins change them and their files", async () => {
  const id = await add("a", await uploadPhoto());
  await add("b");
  const other = crypto.randomUUID();
  for (const name of ["foto.jpg", `a/${other}.jpg`, `${other}.html`]) {
    await expect(upload(admin, name)).rejects.toThrow("row-level security");
  }
  const deleteFiles = "delete from storage.objects where bucket_id = 'barbers' returning name";
  for (const user of [customer, null]) {
    const refusal = user ? "not_allowed" : "permission denied";
    await expect(upload(user, `${other}.jpg`)).rejects.toThrow("row-level security");
    await expect(save({ id, name: "x" }, user)).rejects.toThrow(refusal);
    await expect(move(id, false, user)).rejects.toThrow(refusal);
    expect(await db.as(user, "select name from storage.objects")).toEqual([]);
    expect(await db.as(user, deleteFiles)).toEqual([]);
  }
  expect(await setVisible(id, false, customer)).toEqual([]);
  expect(await db.as(customer, "delete from public.barbers returning id")).toEqual([]);
  await expect(setVisible(id, false, null)).rejects.toThrow("permission denied");
  await expect(db.as(null, "delete from public.barbers")).rejects.toThrow("permission denied");
  // An admin who did not do the second step to sign in cannot either.
  await expect(save({ id, name: "x" }, admin, "aal1")).rejects.toThrow("not_allowed");
  // Not even an admin skips the checks of save_barber.
  await expect(db.as(admin, "update public.barbers set name = 'x'")).rejects.toThrow(
    "permission denied",
  );
  expect(await names()).toBe("a,b");
  expect(await db.as(admin, deleteFiles)).toHaveLength(1);
});
