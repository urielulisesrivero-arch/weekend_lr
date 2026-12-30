import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

const CUT = 1_500_000;

let db: TestDatabase;
let admin: string;
let cut: string;
let customer: string;
/** The day of the shop, and the points of one cut on it. */
let today: string;
let points: number;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  const [row] = await db.query<{ id: string; today: string; thursday: boolean }>(
    `select id, private.shop_now()::date::text as today,
       extract(isodow from private.shop_now()) = 4 as thursday
     from public.services where name = 'Corte'`,
  );
  ({ id: cut, today } = row!);
  points = row!.thursday ? 200 : 100;
  // The barbers can record a visit after closing.
  await db.query("update public.opening_days set open = false");
});
beforeEach(async () => {
  customer = await save();
});
afterAll(() => db.close());

type Data = { id?: string | null; name?: string; phone?: string | null; birth?: string | null };

async function save({ id = null, name = "Rosa Prueba", phone = null, birth = null }: Data = {}) {
  const [row] = await db.as<{ id: string }>(
    admin,
    "select public.save_customer($1, $2, $3, $4) as id",
    [id, name, phone, birth],
  );
  return row!.id;
}

type Reward = { id: string; points: number; discount_percent: number };
type Visit = { price?: number; birthday?: boolean; reward?: Reward; of?: string };

async function visit({ price = CUT, birthday = false, reward, of = customer }: Visit = {}) {
  const [row] = await db.as<{ id: string }>(
    admin,
    "select public.add_visit($1, $2, $3, $4, $5, $6, $7) as id",
    [of, cut, price, birthday, reward?.id, reward?.points, reward?.discount_percent],
  );
  return row!.id;
}

const remove = (id: string) => db.as(admin, "select public.remove_visit($1)", [id]);

async function account(id = customer) {
  const [row] = await db.query<{ points: number; money: number; bookings: number }>(
    `select
       (select coalesce(sum(points), 0)::int from public.point_movements where customer_id = $1) as points,
       (select coalesce(sum(amount_cents), 0)::int from public.balance_movements where customer_id = $1) as money,
       (select count(*)::int from public.bookings where customer_id = $1 and status = 'confirmed') as bookings`,
    [id],
  );
  return row!;
}

async function firstReward() {
  const [reward] = await db.query<Reward>(
    "select id, points, discount_percent from public.rewards order by points limit 1",
  );
  return reward!;
}

describe("a customer without an account", () => {
  it("needs only a name, and nobody can sign in as them", async () => {
    const [row] = await db.query(
      "select account_id, email, phone, birth_date, role from public.profiles where id = $1",
      [customer],
    );
    expect(row).toEqual({
      account_id: null,
      email: null,
      phone: null,
      birth_date: null,
      role: "customer",
    });
    expect(await db.query("select 1 from auth.users where id = $1", [customer])).toEqual([]);
  });

  it("can be corrected and found", async () => {
    await save({ id: customer, name: " Rosa Corregida ", phone: "+5493804123456" });
    const found = await db.as(admin, "select full_name from public.search_users($1)", [
      ["corregida", "3804123456"],
    ]);
    expect(found).toEqual([{ full_name: "Rosa Corregida" }]);
  });

  it("is refused with wrong data", async () => {
    await expect(save({ name: "Rosa" })).rejects.toThrow("profiles_full_name_check");
    await expect(save({ phone: "123" })).rejects.toThrow("profiles_phone_check");
    await expect(save({ birth: "2999-01-01" })).rejects.toThrow("invalid_birth_date");
  });

  it("can never be an admin, and the others keep their email, phone, and birth date", async () => {
    const other = await db.createUser();
    const change = (set: string, id: string) =>
      db.query(`update public.profiles set ${set} where id = $1`, [id]);
    await expect(change("role = 'admin'", customer)).rejects.toThrow("profiles_account");
    for (const column of ["email", "phone", "birth_date", "account_id"]) {
      await expect(change(`${column} = null`, other), column).rejects.toThrow("profiles_account");
    }
  });

  it("leaves who added them in the changes of the admins, until they are erased", async () => {
    const changes = () =>
      db.query(
        "select item, action, item_name, changed_by from public.admin_changes where account_id = $1",
        [customer],
      );
    expect(await changes()).toEqual([
      { item: "account", action: "added", item_name: null, changed_by: admin },
    ]);
    await db.as(admin, "select public.erase_customer($1)", [customer]);
    expect(await changes()).toEqual([]);
    expect(await db.query("select 1 from public.profiles where id = $1", [customer])).toEqual([]);
  });

  it("does not change the accounts, which are still deleted with their user", async () => {
    const other = await db.createUser();
    await expect(save({ id: other, name: "Otro Nombre" })).rejects.toThrow("user_not_found");
    await expect(visit({ of: other })).rejects.toThrow("user_not_found");
    await db.query("delete from auth.users where id = $1", [other]);
    expect(await db.query("select 1 from public.profiles where id = $1", [other])).toEqual([]);
  });
});

describe("a visit", () => {
  it("is a paid booking of today, with its points and its sale", async () => {
    const statistics = async () => {
      const [row] = await db.as<{ value: { bookings: number; total_cents: number } }>(
        admin,
        "select public.get_statistics($1, $1) as value",
        [today],
      );
      return row!.value;
    };
    const before = await statistics();
    const id = await visit();
    const [row] = await db.query(
      "select status, booking_date::text, price_cents, points, reviewed_by from public.bookings where id = $1",
      [id],
    );
    expect(row).toEqual({
      status: "confirmed",
      booking_date: today,
      price_cents: CUT,
      points,
      reviewed_by: admin,
    });
    expect(await account()).toEqual({ points, money: 0, bookings: 1 });
    const after = await statistics();
    expect(after.bookings - before.bookings).toBe(1);
    expect(after.total_cents - before.total_cents).toBe(CUT);
  });

  it("counts for the missions", async () => {
    const [mission] = await db.query<{ id: string }>(
      "insert into public.missions (name, goal, points, period) values ('Dos', 2, 50, 'month') returning id",
    );
    await visit();
    const second = await visit();
    expect((await account()).points).toBe(2 * points + 50);
    await remove(second);
    expect((await account()).points).toBe(points);
    await db.query("update public.missions set active = false where id = $1", [mission!.id]);
  });

  it("can spend points in a discount, and gives them back when it was a mistake", async () => {
    const reward = await firstReward();
    const price = CUT * (1 - reward.discount_percent / 100);
    await expect(visit({ reward, price })).rejects.toThrow("not_enough_points");
    const needed = Math.ceil(reward.points / points);
    for (let count = 0; count < needed; count++) await visit();
    await expect(visit({ reward })).rejects.toThrow("price_changed");
    await expect(visit({ reward: { ...reward, points: 1 }, price })).rejects.toThrow(
      "reward_changed",
    );
    expect(await account()).toEqual({ points: needed * points, money: 0, bookings: needed });

    const id = await visit({ reward, price });
    expect((await account()).points).toBe((needed + 1) * points - reward.points);
    const codes = () =>
      db.query("select status, booking_id from public.redemptions where customer_id = $1", [
        customer,
      ]);
    expect(await codes()).toEqual([{ status: "used", booking_id: id }]);
    await remove(id);
    expect(await account()).toEqual({ points: needed * points, money: 0, bookings: needed });
    expect(await codes()).toMatchObject([{ status: "refunded" }]);
  });

  it("can have the birthday discount once, without points", async () => {
    await db.query(
      "update public.opening_days set open = true, first_opens = '00:00', first_closes = '23:59', second_opens = null, second_closes = null",
    );
    try {
      await expect(visit({ price: CUT / 2, birthday: true })).rejects.toThrow(
        "birthday_not_available",
      );
      customer = await save({ birth: `1950${today.slice(4)}` });
      await visit({ price: CUT / 2, birthday: true });
      expect((await account()).points).toBe(0);
      await expect(visit({ price: CUT / 2, birthday: true })).rejects.toThrow(
        "birthday_not_available",
      );
    } finally {
      await db.query("update public.opening_days set open = false");
    }
  });

  it("recorded by mistake leaves no points or money, and stays in the history", async () => {
    const id = await visit();
    await remove(id);
    expect(await account()).toEqual({ points: 0, money: 0, bookings: 0 });
    const [row] = await db.query(
      "select status, rejection_reason from public.bookings where id = $1",
      [id],
    );
    expect(row).toEqual({ status: "rejected", rejection_reason: "Se cargó por error." });
    await expect(remove(id)).rejects.toThrow("visit_not_found");
  });

  it("is not the way to change the booking of a customer with an account", async () => {
    const other = await db.createUser();
    const [booking] = await db.query<{ id: string }>(
      `insert into public.bookings
         (customer_id, service_id, booking_date, price_cents, points, pay_at_shop, status)
       values ($1, $2, $3, $4, 100, true, 'confirmed') returning id`,
      [other, cut, today, CUT],
    );
    await expect(remove(booking!.id)).rejects.toThrow("visit_not_found");
  });

  it("needs a price and a service that are current", async () => {
    await expect(visit({ price: 1 })).rejects.toThrow("price_changed");
    await db.query("update public.services set active = false where id = $1", [cut]);
    await expect(visit()).rejects.toThrow("service_not_available");
    await db.query("update public.services set active = true where id = $1", [cut]);
    expect((await account()).bookings).toBe(0);
  });
});

it("a customer cannot book on a closed day, because it is not a visit", async () => {
  const other = await db.createUser();
  await expect(
    db.as(other, "select public.create_booking($1, $2, null, $3, p_pay_at_shop => true)", [
      cut,
      today,
      CUT,
    ]),
  ).rejects.toThrow("day_closed");
});
