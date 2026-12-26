import { afterAll, beforeAll, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let jose: string;
let maria: string;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  jose = await db.createUser({ full_name: "José Muñoz", phone: "+5491187654321" });
  maria = await db.createUser({ full_name: "MARÍA 100% Agu\u0308ero" });
});
afterAll(() => db.close());

const search = async (caller: string | null, ...words: string[]) => {
  const rows = await db.as<{ id: string }>(caller, "select id from public.search_users($1)", [
    words,
  ]);
  return rows.map((row) => row.id);
};

it("finds names without looking at uppercase letters or accents", async () => {
  for (const word of ["jose", "JOSÉ", "munoz", "Muñoz"]) {
    expect(await search(admin, word), word).toEqual([jose]);
  }
  for (const word of ["maría", "Maria", "AGÜERO"]) {
    expect(await search(admin, word), word).toEqual([maria]);
  }
});

it("finds part of a phone or an email", async () => {
  const [{ email }] = (await db.query("select email from public.profiles where id = $1", [
    jose,
  ])) as [{ email: string }];
  expect(await search(admin, "87654321")).toEqual([jose]);
  expect(await search(admin, email.toUpperCase())).toEqual([jose]);
});

it("needs every word, in any order and field", async () => {
  expect(await search(admin, "muñoz", "8765", "jos")).toEqual([jose]);
  expect(await search(admin, "jose", "aguero")).toEqual([]);
});

it("reads symbols as they are", async () => {
  expect(await search(admin, "%")).toEqual([maria]);
  for (const word of ["_", "\\", "*", "'"]) expect(await search(admin, word)).toEqual([]);
});

it("shows other accounts only to admins", async () => {
  expect(await search(jose, "example.com")).toEqual([jose]);
  await expect(search(null, "jose")).rejects.toThrow(/permission denied/);
});
