import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";

test("an admin starts in the pending bookings", async ({ page }) => {
  await loginAsAdmin(page, await createAccount("admin"));
  await expect(page).toHaveURL(/\/admin\/bookings$/);
  await expect(page.getByRole("link", { name: "Pendientes" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/bookings$/);
  // The numbers of the menu do not make every address valid.
  expect((await page.goto("/admin/missing"))?.status()).toBe(404);
});

/** The number next to a link of the menu, which is not there when nothing waits. */
async function readCount(page: Page, label: string) {
  const link = page
    .getByRole("navigation", { name: "Panel de admin" })
    .getByRole("link", { name: new RegExp(`^${label}( \\d+ sin responder)?$`) });
  return Number(/\d+/.exec(await link.innerText())?.[0] ?? 0);
}

test("the menu counts what waits for an answer", async ({ page }) => {
  const customer = await createAccount();
  const supabase = serviceClient();
  const find = async (table: string, column: string, value: string) => {
    const { data, error } = await supabase.from(table).select("id").eq(column, value).single();
    if (error) throw error;
    return data.id as string;
  };
  const customer_id = await find("profiles", "email", customer.email);
  const service_id = await find("services", "name", "Corte");
  const book = async (amount: number) => {
    const { error } = await supabase.from("bookings").insert(
      Array.from({ length: amount }, () => ({
        customer_id,
        service_id,
        // The last ones, so they do not move the bookings of other tests to another page.
        booking_date: "2031-01-15",
        price_cents: 1500000,
        points: 100,
        receipt_path: `${customer_id}/${randomUUID()}.pdf`,
      })),
    );
    expect(error).toBeNull();
  };
  // Not active, so the customers of other tests do not see it.
  const mission = await supabase
    .from("missions")
    .insert({
      name: `Reseña ${randomUUID().slice(0, 8)}`,
      points: 50,
      period: "once",
      active: false,
    })
    .select("id")
    .single();
  if (mission.error) throw mission.error;
  const request = await supabase.from("mission_requests").insert({
    mission_id: mission.data.id,
    customer_id,
    period_start: "2026-01-01",
    period: "once",
    points: 50,
    counts_from: "2026-01-01",
  });
  expect(request.error).toBeNull();
  await book(1);

  await loginAsAdmin(page, await createAccount("admin"));
  const before = await readCount(page, "Turnos");
  expect(await readCount(page, "Misiones")).toBeGreaterThan(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Opening another page counts again. Other tests add and answer a few at the same time.
  await book(40);
  await page.getByRole("link", { name: /^Misiones/ }).click();
  await expect.poll(() => readCount(page, "Turnos")).toBeGreaterThan(before + 20);

  // So does answering.
  const { error } = await supabase.from("bookings").delete().eq("customer_id", customer_id);
  expect(error).toBeNull();
  await page
    .getByRole("listitem")
    .filter({ hasText: customer.fullName })
    .getByRole("button", { name: "Rechazar" })
    .click();
  await expect.poll(() => readCount(page, "Turnos")).toBeLessThan(before + 20);
});
