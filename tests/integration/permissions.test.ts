import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

// Anyone can call the API of Supabase with the key that is in the browser, so these permissions are
// what protects the data. The README explains what to do when one of these lists changes.

/** What visitors (anon) and signed-in people can do. Row-level security limits the rows. */
const TABLES = `
admin_changes: authenticated SELECT
balance_movements: authenticated SELECT
balances: authenticated SELECT
barbers: anon SELECT
barbers: authenticated DELETE
barbers: authenticated SELECT
barbers: authenticated UPDATE (visible)
booking_companions: authenticated SELECT
bookings: authenticated SELECT
closed_dates: anon SELECT
closed_dates: authenticated DELETE
closed_dates: authenticated INSERT
closed_dates: authenticated SELECT
home_photos: anon SELECT
home_photos: authenticated DELETE
home_photos: authenticated SELECT
mission_awards: authenticated SELECT
mission_requests: authenticated SELECT
missions: authenticated INSERT (goal, name, period, points)
missions: authenticated SELECT
missions: authenticated UPDATE (active, goal, name, period, points)
news_deliveries: authenticated DELETE
news_deliveries: authenticated SELECT
news_deliveries: authenticated UPDATE (sent_at)
news_messages: authenticated INSERT (body, id, photo_alt, subject)
news_messages: authenticated SELECT
opening_days: anon SELECT
opening_days: authenticated SELECT
opening_days: authenticated UPDATE
point_movements: authenticated SELECT
points_balances: authenticated SELECT
profiles: authenticated SELECT
redemptions: authenticated SELECT
rewards: authenticated SELECT
rewards: authenticated UPDATE (discount_percent, points)
settings_changes: authenticated SELECT
services: anon SELECT
services: authenticated INSERT
services: authenticated SELECT
services: authenticated UPDATE
shop_settings: anon SELECT (whatsapp)
shop_settings: authenticated SELECT
shop_settings: authenticated UPDATE (account_holder, cvu, mercado_pago_url, transfer_alias, whatsapp)
special_dates: anon SELECT
special_dates: authenticated DELETE
special_dates: authenticated INSERT
special_dates: authenticated SELECT`;

/** Functions that only work with the data of whoever calls them. */
const OWN_FUNCTIONS = [
  "private.is_active_user",
  "private.is_admin",
  "private.search_text",
  "public.get_my_balance",
  "public.list_birthday_dates",
  "public.list_my_missions",
  "public.redeem_reward",
  "public.request_mission",
  "public.set_booking_alerts",
  "public.set_own_news",
  "public.update_own_contact",
];

/** Whoever has the secret token of an email can call it, also without a session. */
const VISITOR_FUNCTIONS = ["public.unsubscribe_from_news"];

type Victim = {
  id: string;
  booking: string;
  receipt: string;
  request: string;
  service: string;
  message: string;
  photo: string;
  tomorrow: string;
};

/** What a customer would send to change or read the data of another one. */
const ATTACKS: Record<string, (victim: Victim) => [sql: string, params: unknown[]]> = {
  "public.add_balance_note": ({ id }) => ["($1, 100, 'x')", [id]],
  "public.add_home_photo": () => ["(gen_random_uuid(), 'x')", []],
  "public.add_visit": ({ id, service }) => ["($1, $2, 1500000)", [id, service]],
  "public.cancel_booking": ({ booking }) => ["($1)", [booking]],
  "public.claim_news_batch": ({ message }) => ["($1)", [message]],
  "public.collect_booking_difference": ({ booking }) => ["($1, 100)", [booking]],
  "public.count_news_recipients": () => ["()", []],
  "public.create_booking": ({ service, receipt, tomorrow }) => [
    "($1, $3, $2, 1200000, 'ABCDE')",
    [service, receipt, tomorrow],
  ],
  "public.erase_customer": ({ id }) => ["($1)", [id]],
  "public.get_statistics": () => ["('2020-01-01', '2100-01-01')", []],
  "public.list_news_messages": () => ["()", []],
  "public.list_repeated_receipts": ({ booking }) => ["(array[$1::uuid])", [booking]],
  "public.move_barber": () => ["((select id from public.barbers limit 1), false)", []],
  "public.move_booking": ({ booking, tomorrow }) => ["($1, $2::date + 1)", [booking, tomorrow]],
  "public.move_home_photo": ({ photo }) => ["($1, false)", [photo]],
  "public.refund_redemption": () => ["('ABCDE')", []],
  "public.remove_visit": ({ booking }) => ["($1)", [booking]],
  "public.reschedule_booking": ({ booking, tomorrow }) => ["($1, $2)", [booking, tomorrow]],
  "public.review_mission_request": ({ request }) => ["($1, true)", [request]],
  "public.save_barber": () => ["(null, 'x', null, null, null, null, false, null)", []],
  "public.save_customer": ({ id }) => ["($1, 'Otro Nombre', null, null)", [id]],
  "public.search_users": () => ["(array['Victoria'])", []],
  "public.set_birth_date": ({ id }) => ["($1, '1990-01-01')", [id]],
  "public.set_booking_status": ({ booking }) => ["($1, 'confirmed')", [booking]],
  "public.set_user_active": ({ id }) => ["($1, false)", [id]],
  "public.use_redemption": () => ["('ABCDE')", []],
};

/** Row by row, what a customer could try to add. */
const NEW_ROWS = [
  "public.closed_dates (closed_on) values ('2030-01-01')",
  "public.special_dates (special_on, first_opens, first_closes) values ('2030-01-01', '10:00', '12:00')",
  "public.services (name, price_cents, points) values ('x', 100, 1)",
  "public.missions (name, goal, points, period) values ('x', 1, 1, 'month')",
  "public.news_messages (id, subject, body) values (gen_random_uuid(), 'x', 'x')",
  "public.home_photos (id, alt, position) values (gen_random_uuid(), 'x', 3)",
  "public.barbers (name, position) values ('x', 3)",
  "storage.objects (bucket_id, name) values ('barbers', gen_random_uuid() || '.jpg')",
  "storage.objects (bucket_id, name) values ('news', gen_random_uuid() || '.jpg')",
  "storage.objects (bucket_id, name) values ('home', gen_random_uuid() || '.jpg')",
];

const INJECTIONS = [
  "' or '1'='1",
  "'; drop table public.profiles; --",
  "x', now()); delete from public.bookings; --",
  "$$; select 1; $$",
  "% %",
  "\\' or 1=1 --",
];

let db: TestDatabase;
let admin: string;
let victim: Victim;
let attacker: string;
let tables: string[];
let functions: { name: string; visitor: boolean; person: boolean }[];

const FUNCTIONS = `
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  attacker = await db.createUser({ full_name: "Mallory Prueba" });
  victim = await createVictim();
  const names = await db.query<{ name: string }>(
    `select c.oid::regclass::text as name from pg_class c
     where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
       and c.relkind in ('r', 'p', 'v', 'm', 'f') order by 1`,
  );
  tables = names.map(({ name }) => (name.includes(".") ? name : `public.${name}`));
  functions = await db.query(
    `select n.nspname || '.' || p.proname as name,
       has_function_privilege('anon', p.oid, 'execute') as visitor,
       has_function_privilege('authenticated', p.oid, 'execute') as person ${FUNCTIONS} order by 1`,
  );
});
afterAll(() => db.close());

/** A customer with something in every table that has data of customers. */
async function createVictim(): Promise<Victim> {
  const id = await db.createUser({ full_name: "Victoria Prueba" });
  const one = async (sql: string, params: unknown[] = []) =>
    (await db.query<{ id: string }>(`${sql} returning id`, params))[0]!.id;
  const receipt = `${id}/secret.pdf`;
  await db.query("insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    receipt,
  ]);
  const service = await one(
    "insert into public.services (name, price_cents, points) values ('Corte de prueba', 1500000, 100)",
  );
  const booking = await one(
    `insert into public.bookings
       (customer_id, service_id, booking_date, price_cents, points, receipt_path)
     values ($1, $2, private.shop_now()::date + 3, 1500000, 100, $3)`,
    [id, service, receipt],
  );
  await db.query(
    "insert into public.booking_companions (booking_id, position, service_id) values ($1, 1, $2)",
    [booking, service],
  );
  await db.query(
    `insert into public.redemptions (customer_id, code, points, discount_percent)
     values ($1, 'ABCDE', 100, 20)`,
    [id],
  );
  const mission = await one(
    "insert into public.missions (name, points, period, active) values ('Prueba', 50, 'month', true)",
  );
  const request = await one(
    `insert into public.mission_requests (mission_id, customer_id, period_start, period, points, counts_from)
     values ($1, $2, '2026-12-01', 'month', 50, now())`,
    [mission, id],
  );
  const award = await one(
    `insert into public.mission_awards (mission_id, customer_id, period_start, period, points, counts_from)
     values ($1, $2, '2026-11-01', 'month', 50, now())`,
    [mission, id],
  );
  await db.query(
    `insert into public.point_movements (customer_id, kind, points, mission_award_id)
     values ($1, 'mission_earned', 50, $2)`,
    [id, award],
  );
  await db.as(admin, "select public.add_balance_note($1, 700, 'Vive cerca')", [id]);
  await db.as(admin, "select public.set_birth_date($1, '1999-01-02')", [id]);
  const message = await one(
    "insert into public.news_messages (id, subject, body) values (gen_random_uuid(), 'x', 'x')",
  );
  await db.query(
    "insert into public.news_deliveries (customer_id, message_id, batch_id) values ($1, $2, gen_random_uuid())",
    [id, message],
  );
  const [day] = await db.query<{ tomorrow: string }>(
    "select (private.shop_now()::date + 1)::text as tomorrow",
  );
  // The shop has to be open, so that a booking fails for the reason that a test looks for.
  await db.query(
    `insert into public.special_dates (special_on, first_opens, first_closes)
     values ($1, '10:00', '12:00')`,
    [day!.tomorrow],
  );
  // Nobody but the admins can read the one that is hidden.
  await db.query(
    "insert into public.barbers (name, visible, position) values ('Lucas', true, 1), ('Victoria', false, 2)",
  );
  const photo = await one(
    "insert into public.home_photos (id, alt, position) values (gen_random_uuid(), 'x', 1), (gen_random_uuid(), 'y', 2)",
  );
  return { id, booking, receipt, request, service, message, photo, tomorrow: day!.tomorrow };
}

/** Everything in the database, to know whether something changed. */
async function snapshot() {
  const rows: Record<string, unknown> = {};
  for (const table of [...tables, "storage.objects", "auth.users"]) {
    rows[table] = await db.query(`select to_jsonb(t) as row from ${table} t order by 1`);
  }
  return rows;
}

/** The rows that the API returns, or none when the database refuses. */
async function attempt(
  user: string | null,
  sql: string,
  params: unknown[] = [],
  refusal = /permission denied|row-level security|cannot update|cannot delete/,
) {
  try {
    return await db.as(user, sql, params);
  } catch (error) {
    // Any other error, such as one of syntax, would mean that the test tried nothing.
    expect((error as Error).message, sql).toMatch(refusal);
    return [];
  }
}

describe("the permissions of the database", () => {
  it("protects the rows of every table, and no view skips it", async () => {
    const unsafe = await db.query(
      `select c.relname from pg_class c
       where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and case
         when c.relkind in ('r', 'p') then not c.relrowsecurity
         when c.relkind = 'v'
           then not coalesce(c.reloptions @> '{security_invoker=true}', false)
         -- Row-level security does not work in these.
         else c.relkind in ('m', 'f')
       end`,
    );
    expect(unsafe).toEqual([]);
  });

  it("gives visitors and customers only what the list says", async () => {
    const [found] = await db.query<{ list: string }>(
      `with grants as (
         select c.relname, a.grantee, a.privilege_type, null as columns
         from pg_class c, aclexplode(c.relacl) a
         where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
         union all
         select c.relname, a.grantee, a.privilege_type,
           ' (' || string_agg(t.attname, ', ' order by t.attname) || ')'
         from pg_class c join pg_attribute t on t.attrelid = c.oid, aclexplode(t.attacl) a
         where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
         group by 1, 2, 3
       ), lines as (
         select relname || ': ' || case grantee when 0 then 'PUBLIC' else grantee::regrole::text end
           || ' ' || privilege_type || coalesce(columns, '') as line
         from grants
         where grantee = 0 or grantee in ('anon'::regrole, 'authenticated'::regrole)
       )
       select string_agg(line, E'\\n' order by line collate "C") as list from lines`,
    );
    expect(found!.list.split("\n")).toEqual(TABLES.trim().split("\n").sort());
  });

  it("lets visitors and customers call only the functions of the lists", () => {
    const names = (who: "visitor" | "person") =>
      functions.filter((item) => item[who]).map(({ name }) => name);
    expect(names("visitor")).toEqual(VISITOR_FUNCTIONS);
    expect(names("person")).toEqual(
      [...OWN_FUNCTIONS, ...Object.keys(ATTACKS), ...VISITOR_FUNCTIONS].sort(),
    );
  });

  it("fixes the search_path of every function, and none builds SQL from texts", async () => {
    const unsafe = await db.query(
      `select p.oid::regprocedure::text as name ${FUNCTIONS}
         and (not coalesce(p.proconfig @> array['search_path=""'], false) or p.prosrc ~* '\\mexecute\\M')`,
    );
    expect(unsafe).toEqual([]);
  });
});

describe("the data of another customer", () => {
  it("cannot be read", async () => {
    for (const user of [attacker, null]) {
      for (const table of [...tables, "storage.objects"]) {
        const rows = JSON.stringify(await attempt(user, `select * from ${table}`));
        for (const secret of [victim.id, victim.booking, "Victoria", "ABCDE", "Vive cerca"]) {
          expect(rows, `${table} as ${user ? "customer" : "visitor"}`).not.toContain(secret);
        }
      }
    }
    // The same query does find it for its owner, so the test looks where the data is.
    for (const table of [
      "profiles",
      "bookings",
      "booking_companions",
      "redemptions",
      "point_movements",
    ]) {
      expect(await db.as(victim.id, `select * from public.${table}`), table).toHaveLength(1);
    }
    expect(await db.as(victim.id, "select name from storage.objects")).toEqual([
      { name: victim.receipt },
    ]);
  });

  it("cannot be changed, nor the data of the shop", async () => {
    const before = await snapshot();
    for (const user of [attacker, null]) {
      for (const table of [...tables, "storage.objects"]) {
        const [schema, name] = table.split(".");
        const columns = await db.query<{ column: string }>(
          `select column_name as column from information_schema.columns
           where table_schema = $1 and table_name = $2`,
          [schema, name],
        );
        // Without conditions, so row-level security is the only thing that can stop them.
        for (const { column } of columns) {
          await attempt(user, `update ${table} set ${column} = null`);
          await attempt(user, `update ${table} set ${column} = ${column}`);
        }
        await attempt(user, `delete from ${table}`);
      }
      for (const row of NEW_ROWS) await attempt(user, `insert into ${row}`);
      await attempt(user, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
        `${victim.id}/other.pdf`,
      ]);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("cannot be read or changed with a function", async () => {
    const before = await snapshot();
    for (const [name, attack] of Object.entries(ATTACKS)) {
      const [args, params] = attack(victim);
      const sql = `select * from ${name}${args}`;
      await expect(db.as(null, sql, params), name).rejects.toThrow(
        /permission denied for function/,
      );
      // Customers can call it, so the function itself has to refuse or return nothing.
      const rows = JSON.stringify(await attempt(attacker, sql, params, /^[a-z]+(_[a-z]+)+$/));
      for (const secret of [victim.id, "Victoria", "ABCDE"]) {
        expect(rows, name).not.toContain(secret);
      }
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe("a text with SQL", () => {
  it.each(INJECTIONS)("is kept as a text: %s", async (text) => {
    const customer = await db.createUser({ full_name: text });
    const nameOf = async () =>
      (await db.query("select full_name from public.profiles where id = $1", [customer]))[0];
    expect(await nameOf()).toEqual({ full_name: text });
    await db.as(customer, "select public.update_own_contact($1, '+5491123456780')", [`${text} 2`]);
    expect(await nameOf()).toEqual({ full_name: `${text} 2` });
    await db.as(admin, "select public.add_balance_note($1, 100, $2)", [customer, text]);
    expect(
      await db.query("select note from public.balance_movements where customer_id = $1", [
        customer,
      ]),
    ).toEqual([{ note: text }]);

    // The words of a search have to be in the account, so it only finds the one with that text.
    const found = await db.as<{ id: string }>(admin, "select id from public.search_users($1)", [
      [text],
    ]);
    expect(found.map(({ id }) => id)).toContain(customer);
    expect(found.map(({ id }) => id)).not.toContain(victim.id);
  });

  it.each(INJECTIONS)("is kept as a text in what an admin writes: %s", async (text) => {
    const before = await snapshot();
    const inputs = {
      "public.services (name, price_cents, points) values ($1, 100, 1)": ["name"],
      "public.missions (name, points, period) values ($1, 1, 'month')": ["name"],
      "public.news_messages (id, subject, body, photo_alt) values (gen_random_uuid(), $1, $1, $1)":
        ["subject", "body", "photo_alt"],
      "public.closed_dates (closed_on, reason) values ('2030-01-01', $1)": ["reason"],
    };
    for (const [insert, columns] of Object.entries(inputs)) {
      const table = insert.split(" ")[0]!;
      await db.as(admin, `insert into ${insert}`, [text]);
      for (const column of columns) {
        const saved = await db.query(`select 1 from ${table} where ${column} = $1`, [text]);
        expect(saved, `${table}.${column}`).toHaveLength(1);
      }
      await db.query(`delete from ${table} where ${columns[0]} = $1`, [text]);
    }
    // The history of the changes stays, with the text in the ones of the service and the mission.
    const history = await db.query(
      "delete from public.admin_changes where item_name = $1 returning item, action",
      [text],
    );
    expect(history).toHaveLength(4);
    // Nothing else changed.
    expect(await snapshot()).toEqual(before);

    for (const column of [
      "transfer_alias",
      "cvu",
      "account_holder",
      "mercado_pago_url",
      "whatsapp",
    ]) {
      const save = db.as(admin, `update public.shop_settings set ${column} = $1`, [text]);
      // Some only accept their own format.
      const refused = await save.then(
        () => false,
        (error: Error) => /check constraint/.test(error.message),
      );
      const [settings] = await db.query(`select ${column} as value from public.shop_settings`);
      if (!refused) expect(settings, column).toEqual({ value: text });
      else expect(settings, column).not.toEqual({ value: text });
    }

    await db.query(
      "update public.bookings set status = 'pending', rejection_reason = null where id = $1",
      [victim.booking],
    );
    await db.as(admin, "select public.set_booking_status($1, 'rejected', $2)", [
      victim.booking,
      text,
    ]);
    expect(
      await db.query("select rejection_reason from public.bookings where id = $1", [
        victim.booking,
      ]),
    ).toEqual([{ rejection_reason: text }]);
  });

  it.each(INJECTIONS)("finds no code, receipt, or phone: %s", async (text) => {
    const before = await snapshot();
    for (const name of ["use_redemption", "refund_redemption"]) {
      await expect(db.as(admin, `select public.${name}($1)`, [text])).rejects.toThrow(
        /^redemption_not/,
      );
    }
    await expect(
      db.as(attacker, "select public.update_own_contact('Ana', $1)", [text]),
    ).rejects.toThrow(/profiles_phone|check constraint/);
    const book = (receipt: string, code: string | null) =>
      db.as(victim.id, "select public.create_booking($1, $2, $3, 1500000, $4)", [
        victim.service,
        victim.tomorrow,
        receipt,
        code,
      ]);
    await expect(book(text, null)).rejects.toThrow("receipt_required");
    await expect(book(victim.receipt, text)).rejects.toThrow("code_not_available");
    expect(await snapshot()).toEqual(before);
  });
});
