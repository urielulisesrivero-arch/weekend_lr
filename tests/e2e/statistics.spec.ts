import { randomInt, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";

test("an admin sees the sales and the redeemed points of a period", async ({ page }) => {
  const customer = await createAccount();
  const supabase = serviceClient();
  const profile = await supabase.from("profiles").select("id").eq("email", customer.email).single();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  if (profile.error ?? service.error) throw profile.error ?? service.error;
  const customer_id = profile.data.id;
  // Other tests share the database, so this one uses a month of its own, far in the future.
  const year = randomInt(2100, 9000);
  const month = String(randomInt(1, 13)).padStart(2, "0");
  const bookings = await supabase.from("bookings").insert(
    [
      { booking_date: `${year}-${month}-03`, status: "confirmed", price_cents: 1500000 },
      { booking_date: `${year}-${month}-04`, status: "confirmed", price_cents: 1700000 },
      { booking_date: `${year}-${month}-04`, status: "confirmed", price_cents: 1000000 },
      { booking_date: `${year}-${month}-05`, status: "no_show", price_cents: 9900000 },
      { booking_date: `${year}-${month}-05`, status: "cancelled", price_cents: 9900000 },
    ].map((booking) => ({
      ...booking,
      customer_id,
      service_id: service.data.id,
      points: 0,
      receipt_path: `${customer_id}/${randomUUID()}.pdf`,
    })),
  );
  if (bookings.error) throw bookings.error;
  const redemption = await supabase.from("redemptions").insert({
    customer_id,
    code: randomUUID().slice(0, 5).toUpperCase(),
    points: 400,
    discount_percent: 20,
    created_at: `${year}-${month}-04T15:00:00Z`,
  });
  if (redemption.error) throw redemption.error;

  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Estadísticas");
  await expect(page.getByRole("link", { name: "Este mes" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.getByLabel("Desde").fill(`${year}-${month}-01`);
  await page.getByLabel("Hasta").fill(`${year}-${month}-28`);
  await page.getByRole("button", { name: "Ver período" }).click();

  await expect(
    page.getByRole("heading", { name: `Del 01/${month}/${year} al 28/${month}/${year}` }),
  ).toBeVisible();
  const value = (name: string) =>
    page.locator("dt", { hasText: name }).locator("xpath=following-sibling::dd[1]");
  await expect(value("Total vendido")).toHaveText("$42.000");
  await expect(value("Turnos vendidos")).toHaveText("3");
  await expect(value("Puntos canjeados")).toHaveText("400");
  const ranking = page.getByRole("table", { name: "Los días con más ventas" }).getByRole("row");
  await expect(ranking).toHaveCount(3);
  // The accessibility tests skip the bars, because they are decorative.
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(ranking.nth(1).locator("[aria-hidden]")).toHaveCSS(
    "background-color",
    "rgb(243, 241, 236)",
  );
  await expect(ranking.nth(1)).toContainText(`04/${month}/${year}2$27.000`);
  await expect(ranking.nth(2)).toContainText(`03/${month}/${year}1$15.000`);
  await expect(
    page.getByRole("table", { name: "Ventas por día de la semana" }).getByRole("row"),
  ).toHaveCount(8);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByLabel("Desde").fill(`${year}-${month}-06`);
  await page.getByRole("button", { name: "Ver período" }).click();
  await expect(page.getByText("No hay ventas en este período.")).toBeVisible();
});

test("a customer cannot open the statistics", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/admin/statistics");
  await expect(page).toHaveURL(/\/profile$/);
});
