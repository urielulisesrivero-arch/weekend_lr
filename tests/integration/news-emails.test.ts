import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PHOTO_MAX_BYTES } from "@/features/news/domain/photo";
import { createDatabase, type TestDatabase } from "./database";

type Claimed = { delivery_id: string; batch_id: string; email: string; unsubscribe_token: string };

let db: TestDatabase;
let admin: string;
beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
});
afterAll(() => db.close());

const ACCEPTED = { accepts_news: true };
const claim = (id: string, user: string | null = admin) =>
  db.as<Claimed>(user, "select * from public.claim_news_batch($1)", [id]);
const claimBirthdays = () => db.query<Claimed>("select * from public.claim_birthday_batch()");
const list = (user = admin) =>
  db.as<{ id: string; sent: number; unconfirmed: number; pending: number }>(
    user,
    "select id, sent, unconfirmed, pending from public.list_news_messages()",
  );
const count = async (user = admin) =>
  (await db.as<{ count: number }>(user, "select public.count_news_recipients() count"))[0]!.count;

async function write(user: string | null = admin) {
  const id = crypto.randomUUID();
  await db.as(
    user,
    "insert into public.news_messages (id, subject, body) values ($1, 'Hola', 'Texto')",
    [id],
  );
  return id;
}
async function emailOf(id: string) {
  const [row] = await db.query<{ email: string }>(
    "select email from public.profiles where id = $1",
    [id],
  );
  return row!.email;
}

beforeEach(async () => {
  await db.query("delete from public.news_messages");
  await db.query("delete from public.news_deliveries");
  await db.query("update public.profiles set news_accepted_at = null");
});

describe("accounts that did not confirm their email", () => {
  const setConfirmed = (id: string, date: string | null) =>
    db.query("update auth.users set email_confirmed_at = $2 where id = $1", [id, date]);

  it("do not count or get a message until they confirm", async () => {
    const id = await db.createUser(ACCEPTED);
    await setConfirmed(id, null);
    expect(await count()).toBe(0);
    expect(await claim(await write())).toEqual([]);

    await setConfirmed(id, new Date().toISOString());
    expect(await count()).toBe(1);
    const claimed = await claim(await write());
    expect(claimed.map((row) => row.email)).toEqual([await emailOf(id)]);
  });

  it("do not get the messages from before they confirmed", async () => {
    const id = await db.createUser(ACCEPTED);
    await setConfirmed(id, null);
    const message = await write();
    await setConfirmed(id, new Date(Date.now() + 1000).toISOString());
    expect((await list())[0]).toMatchObject({ id: message, pending: 0 });
    expect(await claim(message)).toEqual([]);
  });

  it("do not get a birthday email", async () => {
    const [today] = await db.query<{ date: string }>(
      "select (private.shop_now()::date - interval '30 years')::date::text date",
    );
    const id = await db.createUser({ ...ACCEPTED, birth_date: today!.date });
    await setConfirmed(id, null);
    expect(await claimBirthdays()).toEqual([]);
    await setConfirmed(id, new Date().toISOString());
    expect((await claimBirthdays()).map((row) => row.email)).toEqual([await emailOf(id)]);
  });
});

describe("who gets a message", () => {
  it("only active customers who accepted, with their own token", async () => {
    const yes = await db.createUser(ACCEPTED);
    await db.createUser();
    const deactivated = await db.createUser(ACCEPTED);
    await db.query("update public.profiles set active = false where id = $1", [deactivated]);
    await db.query("update public.profiles set news_accepted_at = now() where id = $1", [admin]);
    expect(await count()).toBe(1);
    const claimed = await claim(await write());
    const [profile] = await db.query(
      "select email, unsubscribe_token from public.profiles where id = $1",
      [yes],
    );
    expect(claimed).toHaveLength(1);
    expect(claimed[0]).toMatchObject(profile!);
  });

  it("not the people who accepted after it was written", async () => {
    const id = await write();
    const later = await db.createUser(ACCEPTED);
    await db.query(
      "update public.profiles set news_accepted_at = now() + interval '1 hour' where id = $1",
      [later],
    );
    expect(await claim(id)).toEqual([]);
  });

  it("not the people who unsubscribed before their turn", async () => {
    const person = await db.createUser(ACCEPTED);
    const id = await write();
    await db.as(person, "select public.set_own_news(false)");
    expect(await claim(id)).toEqual([]);
    expect((await list())[0]!.pending).toBe(0);
  });
});

describe("a message that was not finished", () => {
  const age = (id: string, time: string) =>
    db.query("update public.news_messages set created_at = now() - $2::interval where id = $1", [
      id,
      time,
    ]);

  it("can continue for a week, and later a reactivated account does not get it", async () => {
    const person = await db.createUser(ACCEPTED);
    await db.query(
      "update public.profiles set news_accepted_at = now() - interval '1 month' where id = $1",
      [person],
    );
    await db.query(
      "update auth.users set email_confirmed_at = now() - interval '1 month' where id = $1",
      [person],
    );
    const id = await write();
    await db.query("update public.profiles set active = false where id = $1", [person]);
    expect(await claim(id)).toEqual([]);
    await db.query("update public.profiles set active = true where id = $1", [person]);
    await age(id, "8 days");
    expect(await list()).toEqual([{ id, sent: 0, unconfirmed: 0, pending: 0 }]);
    expect(await claim(id)).toEqual([]);
    await age(id, "6 days");
    expect((await list())[0]!.pending).toBe(1);
    expect(await claim(id)).toHaveLength(1);
  });
});

describe("sending once", () => {
  it("takes everyone in batches of 50, without repeating anybody", async () => {
    for (let i = 0; i < 53; i++) await db.createUser(ACCEPTED);
    const id = await write();
    const first = await claim(id);
    const second = await claim(id);
    expect([first.length, second.length, (await claim(id)).length]).toEqual([50, 3, 0]);
    expect(new Set([...first, ...second].map((person) => person.email)).size).toBe(53);
    expect(new Set(first.map((person) => person.batch_id)).size).toBe(1);
    expect(second[0]!.batch_id).not.toBe(first[0]!.batch_id);
  });

  it("counts the sent, the unconfirmed, and the pending", async () => {
    await db.createUser(ACCEPTED);
    const id = await write();
    expect(await list()).toEqual([{ id, sent: 0, unconfirmed: 0, pending: 1 }]);
    const [person] = await claim(id);
    expect(await list()).toEqual([{ id, sent: 0, unconfirmed: 1, pending: 0 }]);
    await db.as(admin, "update public.news_deliveries set sent_at = now() where id = $1", [
      person!.delivery_id,
    ]);
    expect(await list()).toEqual([{ id, sent: 1, unconfirmed: 0, pending: 0 }]);
  });

  it("takes again the people of a refused batch, but not the ones who got it", async () => {
    await db.createUser(ACCEPTED);
    const id = await write();
    const release = "delete from public.news_deliveries where batch_id = $1";
    await db.as(admin, release, [(await claim(id))[0]!.batch_id]);
    const [again] = await claim(id);
    expect(again).toBeDefined();
    await db.as(admin, "update public.news_deliveries set sent_at = now()");
    await db.as(admin, release, [again!.batch_id]);
    expect(await claim(id)).toEqual([]);
  });

  it("refuses the same message twice", async () => {
    const id = await write();
    await expect(
      db.as(admin, "insert into public.news_messages (id, subject, body) values ($1, 'a', 'b')", [
        id,
      ]),
    ).rejects.toThrow(/duplicate key/);
  });
});

describe("the birthday email", () => {
  /** A birth date whose birthday is this many days from today in the shop. */
  async function bornOn(days: number, metadata = ACCEPTED as Record<string, unknown>) {
    const [row] = await db.query<{ birth: string }>(
      `select '2000' || to_char(private.shop_now()::date + $1::integer, '-MM-DD') birth`,
      [days],
    );
    return db.createUser({ ...metadata, birth_date: row!.birth });
  }

  it("goes only on the day, to active customers who accepted, and once", async () => {
    const today = await bornOn(0);
    await bornOn(-1);
    await bornOn(1);
    await bornOn(0, {});
    const deactivated = await bornOn(0);
    await db.query("update public.profiles set active = false where id = $1", [deactivated]);
    const claimed = await claimBirthdays();
    expect(claimed.map((person) => person.email)).toEqual([await emailOf(today)]);
    expect(await claimBirthdays()).toEqual([]);
  });

  it("goes again the next year", async () => {
    const id = await bornOn(0);
    await claimBirthdays();
    await db.query("update public.news_deliveries set birthday_year = birthday_year - 1");
    expect((await claimBirthdays()).map((person) => person.email)).toEqual([await emailOf(id)]);
  });

  it.each([
    ["2027-02-28 10:00", 1],
    ["2028-02-28 10:00", 0],
    ["2028-02-29 10:00", 1],
    ["2027-03-01 10:00", 0],
  ])("on %s, reaches %i people born on February 29", async (now, people) => {
    await db.createUser({ ...ACCEPTED, birth_date: "2000-02-29" });
    const shopNow =
      "create or replace function private.shop_now() returns timestamp language sql stable set search_path = '' as";
    await db.query(`${shopNow} $$ select timestamp '${now}' $$`);
    try {
      expect(await claimBirthdays()).toHaveLength(people);
    } finally {
      await db.query(`${shopNow} $$ select now() at time zone 'America/Argentina/Buenos_Aires' $$`);
    }
  });
});

describe("the photo of a message", () => {
  const upload = (user: string | null, name: string) =>
    db.as(user, "insert into storage.objects (bucket_id, name) values ('news', $1)", [name]);
  const newName = () => `${crypto.randomUUID()}.jpg`;

  it("is optional, and needs a description", async () => {
    const id = await write();
    const insert = (photo_alt: string) =>
      db.as(
        admin,
        "insert into public.news_messages (id, subject, body, photo_alt) values ($1, 'Hola', 'Texto', $2)",
        [crypto.randomUUID(), photo_alt],
      );
    await insert("Un corte");
    await expect(insert(" ")).rejects.toThrow("photo_alt");
    await expect(insert("a".repeat(201))).rejects.toThrow("photo_alt");
    const messages = await db.as<{ id: string; photo_alt: string | null }>(
      admin,
      "select id, photo_alt from public.list_news_messages()",
    );
    expect(messages.find((message) => message.id === id)?.photo_alt).toBeNull();
    expect(messages.map((message) => message.photo_alt)).toContain("Un corte");
  });

  it("only comes from admins, with the name of a message", async () => {
    await expect(upload(admin, newName())).resolves.toEqual([]);
    for (const name of ["foto.jpg", `a/${newName()}`, `${crypto.randomUUID()}.html`]) {
      await expect(upload(admin, name)).rejects.toThrow("row-level security");
    }
    for (const user of [await db.createUser(ACCEPTED), null]) {
      await expect(upload(user, newName())).rejects.toThrow("row-level security");
    }
  });

  it("cannot be replaced, deleted, or listed", async () => {
    const name = newName();
    await upload(admin, name);
    await expect(upload(admin, name)).rejects.toThrow("duplicate key");
    for (const user of [admin, await db.createUser(ACCEPTED), null]) {
      const run = (sql: string) => db.as(user, `${sql} returning id`);
      expect(await db.as(user, "select id from storage.objects")).toEqual([]);
      expect(await run("update storage.objects set name = 'x'")).toEqual([]);
      expect(await run("delete from storage.objects")).toEqual([]);
    }
  });

  it("is public, small, and always a JPEG", async () => {
    expect(await db.query("select * from storage.buckets where id = 'news'")).toEqual([
      {
        id: "news",
        name: "news",
        public: true,
        file_size_limit: PHOTO_MAX_BYTES,
        allowed_mime_types: ["image/jpeg"],
      },
    ]);
  });
});

describe("permissions", () => {
  it("customers and visitors cannot write, read, or send", async () => {
    const customer = await db.createUser(ACCEPTED);
    const id = await write();
    await claim(id);
    await expect(write(customer)).rejects.toThrow(/row-level security/);
    await expect(write(null)).rejects.toThrow(/permission denied/);
    await expect(claim(id, customer)).rejects.toThrow("not_allowed");
    await expect(claim(id, null)).rejects.toThrow(/permission denied/);
    expect(await count(customer)).toBe(0);
    expect(await list(customer)).toEqual([]);
    for (const table of ["news_messages", "news_deliveries"]) {
      expect(await db.as(customer, `select * from public.${table}`)).toEqual([]);
      await expect(db.as(null, `select * from public.${table}`)).rejects.toThrow(
        /permission denied/,
      );
    }
    await db.as(customer, "delete from public.news_deliveries");
    await db.as(customer, "update public.news_deliveries set sent_at = now()");
    expect(
      await db.query("select 1 from public.news_deliveries where sent_at is null"),
    ).toHaveLength(1);
  });

  it("not even an admin takes the birthdays, only the server", async () => {
    await expect(db.as(admin, "select public.claim_birthday_batch()")).rejects.toThrow(
      /permission denied/,
    );
  });
});
