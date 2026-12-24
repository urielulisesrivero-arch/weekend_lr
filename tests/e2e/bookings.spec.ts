import { expect, test } from "@playwright/test";
import { createAccount, loginAsCustomer } from "./accounts";

const receipt = {
  name: "comprobante.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4 test"),
};

test("a customer books a day after uploading the receipt, and sees it pending", async ({
  page,
}) => {
  await loginAsCustomer(page, await createAccount());
  await page.getByRole("link", { name: "Mis turnos" }).click();
  await expect(page.getByText("Todavía no tienes turnos.")).toBeVisible();
  await page.getByRole("link", { name: "Reservar un turno" }).click();

  const reserve = page.getByRole("button", { name: "Reservar" });
  await expect(reserve).toBeDisabled();
  await page.getByRole("radio", { name: "Corte y barba: $17.000" }).check();
  await expect(page.getByText("Total a transferir: $17.000")).toBeVisible();

  // Every Sunday is closed in the starting schedule, and Saturdays only open in the afternoon.
  const day = page.getByLabel("Día");
  const options = await day.getByRole("option").allInnerTexts();
  expect(options.filter((option) => option.startsWith("Miércoles")).length).toBeGreaterThan(3);
  const saturday = options.filter((option) => option.startsWith("Sábado")).at(-1)!;
  await day.selectOption({ label: saturday });
  await expect(page.getByText("Ese día atendemos de 16:00 a 22:00")).toBeVisible();
  await expect(reserve).toBeDisabled();

  const file = page.getByLabel("Comprobante");
  await file.setInputFiles({ ...receipt, name: "nota.txt", mimeType: "text/plain" });
  await expect(page.getByText("Sube una imagen o un PDF.")).toBeVisible();
  await expect(reserve).toBeDisabled();

  await file.setInputFiles(receipt);
  await expect(page.getByText("Comprobante subido")).toBeVisible();
  await reserve.click();

  await expect(page.getByRole("heading", { name: "Mis turnos" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Reservamos tu turno");
  const booking = page.getByRole("listitem").filter({ hasText: saturday });
  await expect(booking).toContainText("Corte y barba");
  await expect(booking).toContainText("$17.000");
  await expect(booking).toContainText("Pendiente");
});

test("a customer does not see the bookings of another customer", async ({ page, browser }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Barba: $10.000", exact: true }).check();
  await page.getByLabel("Día").selectOption({ index: 1 });
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);

  const context = await browser.newContext();
  const other = await context.newPage();
  await loginAsCustomer(other, await createAccount());
  await other.goto("/bookings");
  await expect(other.getByText("Todavía no tienes turnos.")).toBeVisible();
  await context.close();
});
