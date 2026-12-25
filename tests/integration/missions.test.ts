import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

let db: TestDatabase;
let admin: string;
let customer: string;
let service: string;
let receipts = 0;

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  const [row] = await db.query<{ id: string }>(
    "select id from public.services where name = 'Corte'",
  );
  service = row!.id;
});
beforeEach(async () => {
  customer = await db.createUser();
  // Each test sees only its own missions.
  await db.query("update public.missions set active = false");
});
afterAll(() => db.close());

async function addMission(goal: number | null, points: number, period: string, user = admin) {
  const [row] = await db.as<{ id: string }>(
    user,
    `insert into public.missions (name, goal, points, period)
     values ('Prueba', $1, $2, $3) returning id`,
    [goal, points, period],
  );
  return row!.id;
}

/** A pending booking without points of its own, so the balance shows only the missions. */
async function book(date: string, extra: { birthday?: boolean; createdAt?: string } = {}) {
  const [row] = await db.query<{ id: string }>(
    `insert into public.bookings (customer_id, service_id, booking_date, price_cents, points,
       receipt_path, birthday_year, created_at)
     values ($1, $2, $3, 1500000, 0, $4, $5, coalesce($6::timestamptz, now())) returning id`,
    [
      customer,
      service,
      date,
      `${customer}/${++receipts}.pdf`,
      extra.birthday ? 2030 : null,
      extra.createdAt ?? null,
    ],
  );
  return row!.id;
}
const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);
async function confirm(date: string, extra = {}) {
  const id = await book(date, extra);
  await setStatus(id, "confirmed");
  return id;
}
async function balance() {
  const [row] = await db.as<{ points: number }>(
    customer,
    "select coalesce(sum(points), 0)::int points from public.point_movements where customer_id = $1",
    [customer],
  );
  return row!.points;
}
const myMissions = () =>
  db.as(
    customer,
    "select goal, points, period, progress, completed, requested from public.list_my_missions()",
  );
const today = async () =>
  (await db.query<{ day: string }>("select private.shop_now()::date::text as day"))[0]!.day;

describe("missions", () => {
  it.each([
    ["day", ["2030-01-15", "2030-01-15"], "2030-01-16"],
    ["week", ["2030-01-14", "2030-01-20"], "2030-01-21"], // From Monday to Sunday.
    ["month", ["2030-01-01", "2030-01-31"], "2030-02-01"],
  ])("give points once per %s, and start again in the next one", async (period, dates, next) => {
    await addMission(2, 75, period);
    await confirm(dates[0]!);
    expect(await balance()).toBe(0);
    await confirm(next);
    expect(await balance()).toBe(0);
    await confirm(dates[1]!);
    expect(await balance()).toBe(75);
    await confirm(dates[1]!);
    expect(await balance()).toBe(75);
    await confirm(next);
    expect(await balance()).toBe(150);
  });

  it("that are not renewed give points a single time", async () => {
    await addMission(1, 50, "once");
    await confirm("2030-01-15");
    await confirm("2031-06-15");
    expect(await balance()).toBe(50);
    expect(await myMissions()).toEqual([
      { goal: 1, points: 50, period: "once", progress: 1, completed: true, requested: false },
    ]);
  });

  it("count only confirmed bookings, without the birthday discount, made since they exist", async () => {
    await addMission(1, 50, "once");
    await book("2030-01-15");
    await setStatus(await book("2030-01-15"), "rejected");
    await confirm("2030-01-16", { birthday: true });
    await confirm("2030-01-17", { createdAt: "2026-01-01" });
    expect(await balance()).toBe(0);
    expect(await myMissions()).toMatchObject([{ progress: 0, completed: false }]);
  });

  it.each(["cancelled", "no_show"])(
    "take back the points when a booking is %s, and can be earned again",
    async (status) => {
      await addMission(2, 75, "month");
      await confirm("2030-01-15");
      const id = await confirm("2030-01-16");
      const spare = await confirm("2030-01-17");
      await setStatus(spare, status);
      expect(await balance()).toBe(75);
      await setStatus(id, status);
      expect(await balance()).toBe(0);
      await confirm("2030-01-18");
      expect(await balance()).toBe(75);
    },
  );

  it("annul an unused code paid with points that were taken back", async () => {
    await addMission(1, 400, "once");
    const id = await confirm("2030-01-15");
    await db.as(
      customer,
      "select public.redeem_reward(id, points, discount_percent) from public.rewards where points = 400",
    );
    expect(await balance()).toBe(0);
    await setStatus(id, "cancelled");
    expect(await balance()).toBe(0);
    expect(
      await db.query("select status from public.redemptions where customer_id = $1", [customer]),
    ).toEqual([{ status: "refunded" }]);
  });

  it("keep the points already given when an admin changes them", async () => {
    const mission = await addMission(1, 50, "month");
    const id = await confirm("2030-01-15");
    await db.as(admin, "update public.missions set points = 90, goal = 3 where id = $1", [mission]);
    await setStatus(await confirm("2030-01-16"), "cancelled");
    expect(await balance()).toBe(50);
    await db.as(admin, "update public.missions set active = false where id = $1", [mission]);
    expect(await balance()).toBe(50);
    await setStatus(id, "cancelled");
    expect(await balance()).toBe(0);
  });

  it("give their points when an easier goal is already met, or when they are active again", async () => {
    const mission = await addMission(3, 60, "month");
    const day = await today();
    await confirm(day);
    await confirm(day);
    expect(await myMissions()).toMatchObject([{ progress: 2, completed: false }]);
    await db.as(admin, "update public.missions set goal = 2 where id = $1", [mission]);
    expect(await balance()).toBe(60);

    const other = await addMission(1, 10, "month");
    await db.as(admin, "update public.missions set active = false where id = $1", [other]);
    await confirm(day);
    expect(await balance()).toBe(60);
    await db.as(admin, "update public.missions set active = true where id = $1", [other]);
    expect(await balance()).toBe(70);
  });

  it.each(["cancelled", "no_show"])("never give points when a booking is %s", async (status) => {
    const paused = await addMission(1, 75, "month");
    const hard = await addMission(3, 50, "month");
    await db.as(admin, "update public.missions set active = false where id = $1", [paused]);
    // A past month, which is not reviewed again when a mission changes.
    await confirm("2026-01-15");
    const id = await confirm("2026-01-16");
    await db.as(admin, "update public.missions set active = true where id = $1", [paused]);
    await db.as(admin, "update public.missions set goal = 1 where id = $1", [hard]);
    expect(await balance()).toBe(0);
    await setStatus(id, status);
    expect(await balance()).toBe(0);
  });

  it("keep their points after a cancellation when the easier goal is still met", async () => {
    const mission = await addMission(3, 50, "month");
    await confirm("2030-01-15");
    await confirm("2030-01-16");
    const id = await confirm("2030-01-17");
    const last = await confirm("2030-01-18");
    await setStatus(last, "cancelled");
    await db.as(admin, "update public.missions set goal = 2, points = 90 where id = $1", [mission]);
    await setStatus(id, "cancelled");
    expect(await balance()).toBe(50);
  });

  it("start again even when they go back to the first way of renewing", async () => {
    const mission = await addMission(1, 50, "once");
    await confirm("2030-01-15");
    for (const period of ["month", "once"]) {
      await db.as(admin, "update public.missions set period = $2 where id = $1", [mission, period]);
    }
    expect(await myMissions()).toMatchObject([{ progress: 0, completed: false }]);
    await confirm("2030-01-16");
    expect(await balance()).toBe(100);
  });

  it("give the points of every period from now on that an easier goal meets", async () => {
    const mission = await addMission(3, 60, "month");
    for (const date of ["2030-01-15", "2030-01-16", "2030-02-15", "2030-02-16", "2030-03-15"]) {
      await confirm(date);
    }
    await db.as(admin, "update public.missions set goal = 2 where id = $1", [mission]);
    expect(await balance()).toBe(120);
  });

  it("start again when they are renewed in another way", async () => {
    const mission = await addMission(1, 50, "once");
    await confirm("2030-01-15");
    await db.as(admin, "update public.missions set period = 'month' where id = $1", [mission]);
    await setStatus(await book("2030-01-16", { createdAt: "2026-01-01" }), "confirmed");
    expect(await balance()).toBe(50);
    await confirm("2030-01-17");
    expect(await balance()).toBe(100);
  });
});

describe("missions that an admin approves", () => {
  const request = (mission: string, user = customer) =>
    db.as(user, "select public.request_mission($1)", [mission]);
  const pending = async () =>
    (
      await db.query<{ id: string }>(
        "select id from public.mission_requests where customer_id = $1 and status = 'pending'",
        [customer],
      )
    ).map((row) => row.id);
  const review = (id: string, approve: boolean, user = admin) =>
    db.as(user, "select public.review_mission_request($1, $2)", [id, approve]);

  it("give points once, when an admin approves", async () => {
    const mission = await addMission(null, 100, "month");
    await confirm(await today());
    await request(mission);
    await request(mission);
    const [id, ...others] = await pending();
    expect(others).toEqual([]);
    expect(await balance()).toBe(0);
    expect(await myMissions()).toMatchObject([
      { goal: null, progress: 0, completed: false, requested: true },
    ]);
    await review(id!, true);
    expect(await balance()).toBe(100);
    expect(await myMissions()).toMatchObject([{ completed: true, requested: false }]);
    await expect(review(id!, true)).rejects.toThrow("request_not_pending");
    await expect(request(mission)).rejects.toThrow("mission_already_completed");
  });

  it("can be asked for again after a rejection", async () => {
    const mission = await addMission(null, 100, "once");
    await request(mission);
    await review((await pending())[0]!, false);
    expect(await balance()).toBe(0);
    await request(mission);
    await review((await pending())[0]!, true);
    expect(await balance()).toBe(100);
  });

  it("give the points that the customer saw, and do not depend on bookings", async () => {
    const mission = await addMission(null, 100, "month");
    await request(mission);
    await db.as(admin, "update public.missions set points = 5, active = false where id = $1", [
      mission,
    ]);
    await review((await pending())[0]!, true);
    await setStatus(await confirm(await today()), "cancelled");
    expect(await balance()).toBe(100);
  });

  it("cannot be asked for when they are met with bookings, or not active", async () => {
    await expect(request(await addMission(1, 50, "once"))).rejects.toThrow("mission_not_available");
    const mission = await addMission(null, 50, "once");
    await db.as(admin, "update public.missions set active = false where id = $1", [mission]);
    await expect(request(mission)).rejects.toThrow("mission_not_available");
  });

  it("are approved only by admins, and each customer sees only their own requests", async () => {
    const mission = await addMission(null, 100, "once");
    await request(mission);
    const id = (await pending())[0]!;
    await expect(review(id, true, customer)).rejects.toThrow("not_allowed");
    await expect(
      db.as(customer, "update public.mission_requests set status = 'approved' where id = $1", [id]),
    ).rejects.toThrow(/permission denied/);
    const other = await db.createUser();
    const all = "select id from public.mission_requests where id = $1";
    expect(await db.as(customer, all, [id])).toHaveLength(1);
    expect(await db.as(other, all, [id])).toEqual([]);
    await expect(db.as(null, "select public.request_mission($1)", [mission])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("suggested missions", () => {
  it("wait for an admin, and then count only new bookings", async () => {
    const suggested = await db.query<{ id: string }>(
      "select id from public.missions where counts_from = 'infinity' and not active order by created_at",
    );
    expect(suggested).toHaveLength(4);
    expect(await myMissions()).toEqual([]);
    const first = suggested[0]!.id;
    await confirm("2030-01-15");
    await db.as(admin, "update public.missions set points = 60 where id = $1", [first]);
    await db.as(admin, "update public.missions set active = true where id = $1", [first]);
    expect(await balance()).toBe(0);
    await confirm("2030-01-16");
    expect(await balance()).toBe(60);
  });
});

describe("permissions", () => {
  it("let only admins add, edit, and list missions", async () => {
    await expect(addMission(1, 50, "once", customer)).rejects.toThrow(/row-level security/);
    const mission = await addMission(1, 50, "once");
    await db.as(customer, "update public.missions set points = 9999 where id = $1", [mission]);
    expect(await db.query("select points from public.missions where id = $1", [mission])).toEqual([
      { points: 50 },
    ]);
    expect(await db.as(customer, "select id from public.missions")).toEqual([]);
    await expect(db.as(null, "select id from public.missions")).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.as(null, "select * from public.list_my_missions()")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("stop customers from writing awards or running the internal functions", async () => {
    const mission = await addMission(1, 50, "once");
    await expect(
      db.as(
        customer,
        `insert into public.mission_awards
           (mission_id, customer_id, period_start, period, goal, points, counts_from)
         values ($1, $2, '2030-01-01', 'once', 1, 50, now())`,
        [mission, customer],
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.as(customer, "select private.earn_missions($1, '2030-01-01')", [customer]),
    ).rejects.toThrow(/permission denied/);
  });

  it("show each customer only their own awards", async () => {
    await addMission(1, 50, "once");
    await confirm("2030-01-15");
    const other = await db.createUser();
    const awards = "select points from public.mission_awards where customer_id = $1";
    expect(await db.as(customer, awards, [customer])).toHaveLength(1);
    expect(await db.as(other, awards, [customer])).toEqual([]);
    expect(await db.as(other, "select progress from public.list_my_missions()")).toEqual([
      { progress: 0 },
    ]);
  });
});
