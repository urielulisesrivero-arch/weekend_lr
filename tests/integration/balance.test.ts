import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type TestDatabase } from "./database";

const CUT = 1_500_000;
const CUT_AND_BEARD = 1_700_000;
const BEARD = 1_000_000;

let db: TestDatabase;
let admin: string;
let customer: string;
let receipts = 0;

/** Two days ahead avoids time zone differences. */
const DATE = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  db = await createDatabase();
  admin = await db.createAdmin();
  await db.query(
    `update public.opening_days set open = true, first_opens = '00:00', first_closes = '24:00',
     second_opens = null, second_closes = null`,
  );
});
beforeEach(async () => {
  customer = await db.createUser();
});
afterAll(() => db.close());

async function serviceId(name: string) {
  const [row] = await db.query<{ id: string }>("select id from public.services where name = $1", [
    name,
  ]);
  return row!.id;
}

async function bookWithTransfer() {
  const path = `${customer}/${++receipts}.pdf`;
  await db.as(customer, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
    path,
  ]);
  const [row] = await db.as<{ id: string }>(
    customer,
    "select public.create_booking($1, $2, $3, $4) id",
    [await serviceId("Corte"), DATE, path, CUT],
  );
  return row!.id;
}

/** `seen` is the balance that the page showed to the customer. */
async function bookWithBalance(name = "Corte", price = CUT, seen?: number) {
  const [row] = await db.as<{ id: string }>(
    customer,
    `select public.create_booking(p_service_id => $1, p_date => $2, p_receipt_path => null,
       p_price_cents => $3, p_balance_cents => $4) id`,
    [await serviceId(name), DATE, price, seen ?? (await balance())],
  );
  return row!.id;
}

const setStatus = (id: string, status: string) =>
  db.as(admin, "select public.set_booking_status($1, $2)", [id, status]);
const cancel = (id: string) => db.as(customer, "select public.cancel_booking($1)", [id]);
const addNote = (amount: number, note = "Nota de prueba", user = admin) =>
  db.as(user, "select public.add_balance_note($1, $2, $3)", [customer, amount, note]);

async function balance() {
  const [row] = await db.as<{ balance: number }>(
    customer,
    "select public.get_my_balance() balance",
  );
  return Number(row!.balance);
}

/** Leaves the payment of a cut in favor of the customer. */
async function payAndCancel() {
  const id = await bookWithTransfer();
  await setStatus(id, "confirmed");
  await cancel(id);
}

describe("a cancelled booking", () => {
  it("leaves a confirmed payment in favor of the customer, once", async () => {
    const id = await bookWithTransfer();
    await setStatus(id, "confirmed");
    expect(await balance()).toBe(0);
    await cancel(id);
    expect(await balance()).toBe(CUT);
    await expect(cancel(id)).rejects.toThrow("invalid_status_change");
    expect(await balance()).toBe(CUT);
  });

  it("does the same when an admin cancels it", async () => {
    const id = await bookWithTransfer();
    await setStatus(id, "confirmed");
    await setStatus(id, "cancelled");
    expect(await balance()).toBe(CUT);
  });

  it("leaves nothing when the payment was not confirmed", async () => {
    await cancel(await bookWithTransfer());
    await setStatus(await bookWithTransfer(), "rejected");
    expect(await balance()).toBe(0);
  });

  it("leaves the payment in favor when the customer did not come, once", async () => {
    const id = await bookWithTransfer();
    await setStatus(id, "confirmed");
    await setStatus(id, "no_show");
    expect(await balance()).toBe(CUT);
    await expect(setStatus(id, "cancelled")).rejects.toThrow("invalid_status_change");
    expect(await balance()).toBe(CUT);
  });
});

describe("booking with the balance", () => {
  it.each([
    ["Corte", CUT, 0],
    ["Barba", BEARD, 500_000],
    ["Corte y barba", CUT_AND_BEARD, -200_000],
  ])("for %s, keeps the difference written down", async (name, price, left) => {
    await payAndCancel();
    await bookWithBalance(name, price);
    expect(await balance()).toBe(left);
  });

  it("needs money in favor, so a payment is not used twice", async () => {
    await expect(bookWithBalance()).rejects.toThrow("balance_not_available");
    await payAndCancel();
    await bookWithBalance();
    await expect(bookWithBalance()).rejects.toThrow("balance_not_available");
    expect(await balance()).toBe(0);
  });

  it("is refused when the balance is not the one the customer saw", async () => {
    await payAndCancel();
    await bookWithBalance("Barba", BEARD, CUT);
    // Another tab still shows the money of before.
    await expect(bookWithBalance("Corte", CUT, CUT)).rejects.toThrow("balance_changed");
    expect(await balance()).toBe(500_000);
    await addNote(100_000);
    await expect(bookWithBalance("Barba", BEARD, 500_000)).rejects.toThrow("balance_changed");
    await bookWithBalance("Barba", BEARD, 600_000);
    expect(await balance()).toBe(-400_000);
  });

  it("is refused to customers who owe money", async () => {
    await addNote(-200_000);
    await expect(bookWithBalance()).rejects.toThrow("balance_not_available");
  });

  it("gives the points only when the new booking is confirmed", async () => {
    const points = async () => {
      const [row] = await db.query<{ points: number }>(
        "select points from public.points_balances where customer_id = $1",
        [customer],
      );
      return row?.points ?? 0;
    };
    await payAndCancel();
    const id = await bookWithBalance();
    expect(await points()).toBe(0);
    await setStatus(id, "confirmed");
    expect(await points()).toBeGreaterThan(0);
  });

  it.each(["pending", "confirmed"])(
    "gives the money back when a %s booking is cancelled",
    async (status) => {
      await payAndCancel();
      const id = await bookWithBalance("Corte y barba", CUT_AND_BEARD);
      if (status === "confirmed") await setStatus(id, status);
      await cancel(id);
      expect(await balance()).toBe(CUT);
    },
  );

  it("gives the money back when an admin rejects it", async () => {
    await payAndCancel();
    await setStatus(await bookWithBalance(), "rejected");
    expect(await balance()).toBe(CUT);
  });

  it("gives it back without a debt when the customer did not come", async () => {
    await payAndCancel();
    const id = await bookWithBalance("Corte y barba", CUT_AND_BEARD);
    await setStatus(id, "confirmed");
    expect(await balance()).toBe(-200_000);
    await setStatus(id, "no_show");
    expect(await balance()).toBe(CUT);
  });

  it("still checks the price and the receipt of the other bookings", async () => {
    await payAndCancel();
    await expect(bookWithBalance("Corte", BEARD)).rejects.toThrow("price_changed");
    await expect(
      db.as(customer, "select public.create_booking($1, $2, null, $3)", [
        await serviceId("Corte"),
        DATE,
        CUT,
      ]),
    ).rejects.toThrow("receipt_required");
    expect(await balance()).toBe(CUT);
  });
});

describe("the difference paid at the shop", () => {
  const collect = (id: string, amount: number, user = admin) =>
    db.as(user, "select public.collect_booking_difference($1, $2)", [id, amount]);
  const due = async (id: string) =>
    (
      await db.query<{ due: number }>(
        "select balance_due_cents due from public.bookings where id = $1",
        [id],
      )
    )[0]!.due;
  /** Owes $2.000, because the money in favor was the price of a cut. */
  async function bookOwing() {
    await payAndCancel();
    return bookWithBalance("Corte y barba", CUT_AND_BEARD);
  }

  it.each([
    ["Corte y barba", CUT_AND_BEARD, 200_000],
    ["Corte", CUT, 0],
    ["Barba", BEARD, 0],
  ])("is saved in a booking of %s", async (name, price, expected) => {
    await payAndCancel();
    expect(await due(await bookWithBalance(name, price))).toBe(expected);
  });

  it("is nothing in a booking paid with a transfer", async () => {
    expect(await due(await bookWithTransfer())).toBe(0);
  });

  it.each(["pending", "confirmed"])("is recorded once in a %s booking", async (status) => {
    const id = await bookOwing();
    if (status === "confirmed") await setStatus(id, status);
    await collect(id, 200_000);
    expect(await balance()).toBe(0);
    await expect(collect(id, 200_000)).rejects.toThrow("nothing_to_collect");
    // Not even when the customer owes something else.
    await addNote(-200_000);
    await expect(collect(id, 200_000)).rejects.toThrow("nothing_to_collect");
    expect(
      await db.as(
        admin,
        `select amount_cents, booking_id, created_by from public.balance_movements
         where kind = 'booking_collected' and customer_id = $1`,
        [customer],
      ),
    ).toEqual([{ amount_cents: 200_000, booking_id: id, created_by: admin }]);
  });

  it("is the amount that is left when a note covered a part, or all", async () => {
    const id = await bookOwing();
    await addNote(50_000);
    await expect(collect(id, 200_000)).rejects.toThrow("amount_changed");
    await expect(collect(id, 0)).rejects.toThrow("amount_changed");
    await addNote(150_000);
    await expect(collect(id, 200_000)).rejects.toThrow("nothing_to_collect");
    expect(await balance()).toBe(0);
  });

  it("does not include what the customer owes for something else", async () => {
    const id = await bookOwing();
    await addNote(-300_000);
    await expect(collect(id, 500_000)).rejects.toThrow("amount_changed");
    await collect(id, 200_000);
    expect(await balance()).toBe(-300_000);
  });

  it.each([
    ["was collected", true],
    ["was covered by the money of another booking", false],
  ])("is asked only for the last booking when the one before %s", async (_, collected) => {
    const other = await bookWithTransfer();
    await setStatus(other, "confirmed");
    const before = await bookOwing();
    if (collected) await collect(before, 200_000);
    await cancel(other);
    const last = await bookWithBalance("Corte y barba", CUT_AND_BEARD);
    const left = collected ? 200_000 : 400_000;
    expect([await due(before), await due(last)]).toEqual([0, left]);
    await expect(collect(before, 200_000)).rejects.toThrow("nothing_to_collect");
    await collect(last, left);
    expect([await due(last), await balance()]).toEqual([0, 0]);
  });

  it("goes back to the customer when the booking is cancelled later", async () => {
    const id = await bookOwing();
    await collect(id, 200_000);
    await cancel(id);
    expect(await balance()).toBe(CUT_AND_BEARD);
    await expect(collect(id, 200_000)).rejects.toThrow("nothing_to_collect");
  });

  it("can only be recorded by an admin", async () => {
    const id = await bookOwing();
    await expect(collect(id, 200_000, customer)).rejects.toThrow("not_allowed");
    await expect(collect(crypto.randomUUID(), 200_000)).rejects.toThrow("booking_not_found");
    expect(await balance()).toBe(-200_000);
  });
});

describe("notes", () => {
  it("let an admin add money in favor, a debt, or only a text", async () => {
    await addNote(500_000, " Pagó un corte y quiere solo la barba ");
    await addNote(-200_000);
    await addNote(0);
    expect(await balance()).toBe(300_000);
    const rows = await db.as(
      admin,
      `select note, amount_cents, created_by from public.balance_movements
       where customer_id = $1 and amount_cents > 0`,
      [customer],
    );
    expect(rows).toEqual([
      {
        note: "Pagó un corte y quiere solo la barba",
        amount_cents: 500_000,
        created_by: admin,
      },
    ]);
  });

  it.each(["", "   ", "x".repeat(501)])("need a text of up to 500 letters", async (note) => {
    await expect(addNote(100, note)).rejects.toThrow(/note/);
  });

  it("are written and read only by admins", async () => {
    await addNote(500_000);
    await expect(addNote(500_000, "Para mí", customer)).rejects.toThrow("not_allowed");
    expect(await db.as(customer, "select * from public.balance_movements")).toEqual([]);
    expect(await db.as(customer, "select * from public.balances")).toEqual([]);
    await expect(
      db.as(
        customer,
        "insert into public.balance_movements (customer_id, amount_cents, note) values ($1, 1, 'x')",
        [customer],
      ),
    ).rejects.toThrow(/permission denied/);
    // Each customer reads only their own total.
    expect(await balance()).toBe(500_000);
    customer = await db.createUser();
    expect(await balance()).toBe(0);
  });

  it("are refused for a customer who does not exist", async () => {
    customer = "00000000-0000-0000-0000-000000000000";
    await expect(addNote(100)).rejects.toThrow("user_not_found");
  });
});
