import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_PEOPLE } from "@/features/bookings/domain/booking";
import { createDatabase, type TestDatabase } from "./database";

const CUT = 1_500_000;
const CUT_AND_BEARD = 1_700_000;

let db: TestDatabase;
let admin: string;
let customer: string;
let cut: string;
let cutAndBeard: string;
let thursday: string;
let friday: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  const services = await db.query<{ id: string; name: string }>(
    "select id, name from public.services",
  );
  const find = (name: string) => services.find((service) => service.name === name)!.id;
  cut = find("Corte");
  cutAndBeard = find("Corte y barba");
  const [row] = await db.query<{ thursday: string }>(
    `select min(d)::date::text as thursday from generate_series(
       private.shop_now()::date + 1, private.shop_now()::date + 7, '1 day') d
     where extract(isodow from d) = 4`,
  );
  thursday = row!.thursday;
  friday = new Date(Date.parse(thursday) + 86_400_000).toISOString().slice(0, 10);
  await db.query(
    "update public.opening_days set open = true, first_opens = '00:00', first_closes = '23:59', second_opens = null, second_closes = null",
  );
});
beforeEach(async () => {
  customer = await db.createUser({ birth_date: `2000${friday.slice(4)}` });
});
afterAll(() => db.close());

type Options = {
  own?: string;
  others?: (string | null)[];
  price: number;
  date?: string;
  code?: string;
  birthday?: boolean;
  balance?: number;
  atShop?: boolean;
};

async function book(options: Options) {
  const { own = cut, others = [cut], price, date = friday } = options;
  const { code = null, birthday = false, balance = null, atShop = false } = options;
  let path: string | null = null;
  if (balance === null && !atShop) {
    path = `${customer}/${++receipts}.pdf`;
    await db.as(customer, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
      path,
    ]);
  }
  const [row] = await db.as<{ id: string }>(
    customer,
    "select public.create_booking($1, $2, $3, $4, $5, $6, $7, $8, $9::uuid[]) id",
    [own, date, path, price, code, birthday, balance, atShop, others],
  );
  return row!.id;
}

const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);

async function read(id: string) {
  const [row] = await db.query<{ price_cents: number; points: number; others: string[] }>(
    `select price_cents, points, array(
       select s.name from public.booking_companions c join public.services s on s.id = c.service_id
       where c.booking_id = b.id order by c.position) as others
     from public.bookings b where id = $1`,
    [id],
  );
  return row!;
}

async function account() {
  const [row] = await db.query<{ points: number; money: number }>(
    `select
       (select coalesce(sum(points), 0)::int from public.point_movements where customer_id = $1) as points,
       (select coalesce(sum(amount_cents), 0)::int from public.balance_movements where customer_id = $1) as money`,
    [customer],
  );
  return row!;
}

const countBookings = async () =>
  (await db.query("select 1 from public.bookings where customer_id = $1", [customer])).length;

describe("a booking for several people", () => {
  it("adds up the price and the points of everyone, in the account of the customer", async () => {
    const id = await book({
      own: cutAndBeard,
      others: [cut, cutAndBeard],
      price: CUT + 2 * CUT_AND_BEARD,
    });
    expect(await read(id)).toEqual({
      price_cents: CUT + 2 * CUT_AND_BEARD,
      points: 300,
      others: ["Corte", "Corte y barba"],
    });
    await setStatus(id, "confirmed");
    expect(await account()).toEqual({ points: 300, money: 0 });
    await setStatus(id, "cancelled");
    expect(await account()).toEqual({ points: 0, money: CUT + 2 * CUT_AND_BEARD });
  });

  it("gives double points to everyone on a Thursday", async () => {
    expect((await read(await book({ price: 2 * CUT, date: thursday }))).points).toBe(400);
  });

  it("is for one person when nobody else is added, like before", async () => {
    expect(await read(await book({ others: [], price: CUT }))).toEqual({
      price_cents: CUT,
      points: 100,
      others: [],
    });
  });

  it("applies a code only to the service of the customer", async () => {
    await db.query(
      `insert into public.redemptions (customer_id, code, points, discount_percent)
       values ($1, 'FAM80', 1000, 80)`,
      [customer],
    );
    const everyone = 2 * (CUT * 0.2);
    await expect(book({ price: everyone, code: "FAM80" })).rejects.toThrow("price_changed");
    const id = await book({ price: CUT * 0.2 + CUT, code: "FAM80" });
    expect((await read(id)).points).toBe(200);
  });

  it("applies the birthday only to the customer, and the others still give points", async () => {
    await expect(book({ price: CUT, birthday: true })).rejects.toThrow("price_changed");
    const id = await book({ price: CUT / 2 + CUT, birthday: true });
    expect((await read(id)).points).toBe(100);
  });

  it("can be paid with the balance, and what is missing is paid at the shop", async () => {
    await db.as(admin, "select public.add_balance_note($1, 2000000, 'A favor')", [customer]);
    const id = await book({ price: 2 * CUT, balance: 2_000_000 });
    const [row] = await db.query("select balance_due_cents from public.bookings where id = $1", [
      id,
    ]);
    expect(row).toEqual({ balance_due_cents: 1_000_000 });
  });

  it("can be paid at the shop", async () => {
    const id = await book({ price: 2 * CUT, atShop: true });
    await setStatus(id, "confirmed");
    expect(await account()).toEqual({ points: 200, money: 0 });
  });

  it("has a limit of people", async () => {
    const others = Array.from({ length: MAX_PEOPLE - 1 }, () => cut);
    await book({ others, price: MAX_PEOPLE * CUT });
    await expect(book({ others: [...others, cut], price: (MAX_PEOPLE + 1) * CUT })).rejects.toThrow(
      "too_many_people",
    );
    expect(await countBookings()).toBe(1);
  });

  it("refuses the price of fewer people", async () => {
    await expect(book({ price: CUT })).rejects.toThrow("price_changed");
    expect(await countBookings()).toBe(0);
  });

  it("refuses a service that is missing or not offered anymore", async () => {
    const [old] = await db.query<{ id: string }>(
      `insert into public.services (name, price_cents, points, active)
       values ('Viejo', 100000, 10, false) returning id`,
    );
    for (const service of [old!.id, "00000000-0000-4000-8000-000000000000", null]) {
      await expect(book({ others: [cut, service], price: 2 * CUT })).rejects.toThrow(
        "service_not_available",
      );
    }
    expect(await countBookings()).toBe(0);
  });

  it("keeps the services when the data of the customer is deleted", async () => {
    const id = await book({ price: 2 * CUT });
    await setStatus(id, "rejected");
    await db.as(admin, "select public.erase_customer($1)", [customer]);
    expect((await read(id)).others).toEqual(["Corte"]);
  });

  it("counts as one booking with the total in the statistics", async () => {
    const statistics = async () => {
      const [row] = await db.as<{ value: { bookings: number; total_cents: number } }>(
        admin,
        "select public.get_statistics($1, $1) as value",
        [friday],
      );
      return row!.value;
    };
    const before = await statistics();
    await setStatus(await book({ price: 2 * CUT }), "confirmed");
    const after = await statistics();
    expect(after.bookings - before.bookings).toBe(1);
    expect(after.total_cents - before.total_cents).toBe(2 * CUT);
  });
});

it("the API finds only one way from a booking to its services", async () => {
  // PostgREST takes a table as a link between two others when its primary key has both keys.
  const columns = await db.query<{ name: string }>(
    `select a.attname as name from pg_index i
     join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
     where i.indrelid = 'public.booking_companions'::regclass and i.indisprimary
     order by 1`,
  );
  expect(columns.map(({ name }) => name)).toEqual(["booking_id", "position"]);
});
