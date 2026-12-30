import { expect, test } from "@playwright/test";
import { createAccount, givePoints, loginAsAdmin, loginAsCustomer, redeemPoints } from "./accounts";
import { chooseDay, openDays } from "./calendar";

test("an admin corrects a birth date, and the customer books with the birthday discount", async ({
  page,
  browser,
}) => {
  const customer = await createAccount();
  await givePoints(customer, 400);
  await loginAsCustomer(page, customer);
  await expect(page.getByText("Fecha de nacimiento 20/05/2000")).toBeVisible();
  await page.goto("/bookings/new");
  const dates = await openDays(page).evaluateAll((days) =>
    days.map((day) => (day as HTMLInputElement).value),
  );
  const birthday = dates[7]!;

  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.goto(`/admin/users?search=${customer.email}`);
  const form = admin.getByRole("form", { name: `Fecha de nacimiento de ${customer.email}` });
  await form.getByLabel("Fecha de nacimiento").fill("2999-01-01");
  await form.getByRole("button").click();
  await expect(form.getByText("Revisa la fecha de nacimiento.")).toBeVisible();
  // The year 2000 has a February 29, so every date exists in it.
  await form.getByLabel("Fecha de nacimiento").fill(`2000${birthday.slice(4)}`);
  await form.getByRole("button").click();
  await expect(form.getByRole("status")).toBeVisible();

  await page.goto("/points");
  await redeemPoints(page, 20);
  await expect(page.getByText("Tu código es")).toBeVisible();
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Corte $15.000", exact: true }).check();
  const discount = page.getByLabel("Descuento");
  const option = discount.getByRole("option", { name: "50% por tu cumpleaños" });
  await chooseDay(page, birthday);
  await discount.selectOption({ label: "50% por tu cumpleaños" });
  await expect(page.getByText("Total a transferir $7.500")).toBeVisible();
  await expect(page.getByText("Muestra tu DNI físico en la barbería.")).toBeVisible();
  await expect(page.getByText("pierdes el descuento de este año")).toBeVisible();

  // It covers three open days, and these are only the open days.
  await chooseDay(page, dates[9]!);
  await expect(option).toHaveCount(1);
  await chooseDay(page, dates[10]!);
  await expect(option).toHaveCount(0);

  // Another day takes the discount away.
  await chooseDay(page, 0);
  await expect(option).toHaveCount(0);
  await expect(page.getByText("Total a transferir $15.000")).toBeVisible();
  await chooseDay(page, birthday);
  await expect(page.getByText("Total a transferir $7.500")).toBeVisible();

  await page.getByLabel("Comprobante").setInputFiles({
    name: "comprobante.pdf",
    mimeType: "application/pdf",
    // Not the file of another test, because the panel would name this customer there too.
    buffer: Buffer.from(`%PDF-1.4 ${customer.email}`),
  });
  await page.getByRole("button", { name: "Reservar" }).click();
  const booking = page.getByRole("listitem").filter({ hasText: "$7.500" });
  await expect(booking).toContainText("muestra tu DNI físico");

  // The discount is used, and the code is still available.
  await page.goto("/bookings/new");
  await chooseDay(page, birthday);
  await expect(option).toHaveCount(0);
  await expect(discount.getByRole("option", { name: "20% con el código" })).toHaveCount(1);

  await admin.goto("/admin/bookings");
  const review = admin.getByRole("listitem").filter({ hasText: customer.fullName });
  await expect(review).toContainText("suma 0 puntos");
  const [, month, date] = birthday.split("-");
  await expect(review).toContainText(`Pide el DNI físico en el local`);
  await expect(review).toContainText(`nació el ${date}/${month}/2000`);
  await context.close();
});
