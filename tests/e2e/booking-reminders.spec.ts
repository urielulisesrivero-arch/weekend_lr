import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, serviceClient } from "./accounts";
import { inbox, limitEmails } from "./inbox";

const tomorrow = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
}).format(Date.now() + 86_400_000);

/** A customer with a booking for tomorrow, without the UI. */
async function createBooking(status: "pending" | "confirmed") {
  const supabase = serviceClient();
  const customer = await createAccount();
  const find = async (table: string, column: string, value: string) => {
    const { data, error } = await supabase.from(table).select("id").eq(column, value).single();
    if (error) throw error;
    return data.id as string;
  };
  const customer_id = await find("profiles", "email", customer.email);
  const { error } = await supabase.from("bookings").insert({
    customer_id,
    service_id: await find("services", "name", "Corte"),
    booking_date: tomorrow,
    status,
    price_cents: 1500000,
    points: 100,
    receipt_path: `${customer_id}/${randomUUID()}.pdf`,
  });
  if (error) throw error;
  return customer;
}

test("the daily task reminds the confirmed bookings of tomorrow once", async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name === "phone", "There is one task for everyone");
  // The shop is closed these days, and the test of the schedule changes them.
  if ([0, 1].includes(new Date(tomorrow).getUTCDay())) {
    const { error } = await serviceClient()
      .from("special_dates")
      .upsert({ special_on: tomorrow, first_opens: "10:30", first_closes: "13:30" });
    if (error) throw error;
  }
  const confirmed = await createBooking("confirmed");
  const pending = await createBooking("pending");
  const start = (secret: string) =>
    request.get("/api/cron/reminders", { headers: { Authorization: `Bearer ${secret}` } });
  expect((await start("wrong")).status()).toBe(401);
  expect((await request.get("/api/cron/reminders")).status()).toBe(401);
  expect(await inbox(confirmed)).toEqual([]);

  // The ones that the service refuses can be sent later the same day.
  await limitEmails(confirmed.email, true);
  expect((await start("test")).status()).toBe(500);
  expect(await inbox(confirmed)).toEqual([]);
  await limitEmails(confirmed.email, false);
  expect((await start("test")).status()).toBe(200);
  expect((await start("test")).status()).toBe(200);

  const emails = await inbox(confirmed);
  expect(emails).toHaveLength(1);
  expect(emails[0]!.from).toBe("turnos@example.com");
  expect(emails[0]!.subject).toContain("Tu turno es mañana");
  expect(emails[0]!.html).toMatch(/Atendemos de \d\d:\d\d a \d\d:\d\d/);
  expect(await inbox(pending)).toEqual([]);
});
