import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
beforeAll(async () => {
  db = await createDatabase();
});
afterAll(() => db.close());

const ACCEPTED = { accepts_news: true };
const setNews = "select public.set_own_news($1)";
const unsubscribe = "select public.unsubscribe_from_news($1)";

async function news(id: string) {
  const [row] = await db.query<{ accepted: Date | null; token: string }>(
    "select news_accepted_at accepted, unsubscribe_token token from public.profiles where id = $1",
    [id],
  );
  return row!;
}

describe("news", () => {
  it("saves the date of the people who accept when they sign up", async () => {
    const { accepted } = await news(await db.createUser(ACCEPTED));
    expect(Math.abs(Date.now() - accepted!.getTime())).toBeLessThan(60_000);
  });

  it.each([{}, { accepts_news: false }, { accepts_news: null }, { accepts_news: "maybe" }])(
    "creates the account without accepting with %j",
    async (metadata) => {
      expect((await news(await db.createUser(metadata))).accepted).toBeNull();
    },
  );

  it("lets people change their mind, and only for themselves", async () => {
    const id = await db.createUser();
    const other = await db.createUser(ACCEPTED);
    await db.as(id, setNews, [true]);
    expect((await news(id)).accepted).not.toBeNull();
    await db.as(id, setNews, [false]);
    expect((await news(id)).accepted).toBeNull();
    expect((await news(other)).accepted).not.toBeNull();
  });

  it("keeps the first date when accepting twice", async () => {
    const id = await db.createUser(ACCEPTED);
    await db.query("update public.profiles set news_accepted_at = '2026-01-01' where id = $1", [
      id,
    ]);
    const before = await news(id);
    await db.as(id, setNews, [true]);
    expect(await news(id)).toEqual(before);
  });

  it("refuses visitors, deactivated accounts, and direct changes", async () => {
    const id = await db.createUser();
    await expect(db.as(null, setNews, [true])).rejects.toThrow(/permission denied/);
    await expect(db.as(id, "update public.profiles set news_accepted_at = now()")).rejects.toThrow(
      /permission denied/,
    );
    await db.query("update public.profiles set active = false where id = $1", [id]);
    await expect(db.as(id, setNews, [true])).rejects.toThrow("not_allowed");
  });

  it("unsubscribes only the person of the link, without a session and more than once", async () => {
    const id = await db.createUser(ACCEPTED);
    const other = await db.createUser(ACCEPTED);
    const { token } = await news(id);
    await db.as(null, unsubscribe, [token]);
    await db.as(null, unsubscribe, [token]);
    expect((await news(id)).accepted).toBeNull();
    expect((await news(other)).accepted).not.toBeNull();
  });

  it("unsubscribes a deactivated account", async () => {
    const id = await db.createUser(ACCEPTED);
    await db.query("update public.profiles set active = false where id = $1", [id]);
    await db.as(null, unsubscribe, [(await news(id)).token]);
    expect((await news(id)).accepted).toBeNull();
  });

  it("refuses a token that does not exist", async () => {
    await expect(
      db.as(null, unsubscribe, ["00000000-0000-4000-8000-000000000000"]),
    ).rejects.toThrow("invalid_token");
    await expect(db.as(null, unsubscribe, [null])).rejects.toThrow("invalid_token");
  });
});
