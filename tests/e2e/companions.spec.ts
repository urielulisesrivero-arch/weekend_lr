import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, givePoints, loginAsAdmin, loginAsCustomer, redeemPoints } from "./accounts";
import { chooseDay } from "./calendar";

test("a customer books for the family, and an admin sees everyone in one booking", async ({
  page,
  browser,
}) => {
  const customer = await createAccount();
  await givePoints(customer, 400);
  await loginAsCustomer(page, customer);
  await page.goto("/points");
  await redeemPoints(page, 20);
  await expect(page.getByText("Tu código es")).toBeVisible();

  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Corte y barba $17.000" }).check();
  await expect(page.getByText("Total a transferir $17.000")).toBeVisible();
  await chooseDay(page, 0);
  const add = page.getByRole("button", { name: "Agregar otra persona" });
  await add.click();
  const second = page.getByLabel("Persona 2", { exact: true });
  await expect(second).toBeFocused();
  // There is no total to transfer until everyone has a service.
  await expect(page.getByText("Total a transferir")).toBeHidden();
  await expect(page.getByText("el servicio de cada persona")).toBeVisible();
  await second.selectOption({ label: "Corte ($15.000)" });
  await expect(page.getByText("Total a transferir $32.000")).toBeVisible();

  for (const number of [3, 4, 5]) {
    await add.click();
    await page.getByLabel(`Persona ${number}`, { exact: true }).selectOption("Barba ($10.000)");
  }
  await expect(page.getByText("Total a transferir $62.000")).toBeVisible();
  await expect(add).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  for (const number of [5, 4, 3]) {
    await page.getByRole("button", { name: `Quitar persona ${number}` }).click();
    await expect(add).toBeFocused();
  }
  await expect(page.getByText("Total a transferir $32.000")).toBeVisible();

  // The discount is only for the service of the customer.
  await page.getByLabel("Descuento").selectOption({ index: 1 });
  await expect(page.getByText("El descuento vale solo para tu servicio.")).toBeVisible();
  await expect(page.getByText("Total a transferir $28.600")).toBeVisible();
  await page.getByLabel("Comprobante").setInputFiles({
    name: "comprobante.pdf",
    mimeType: "application/pdf",
    // Not the file of another test, because the panel would name this customer there too.
    buffer: Buffer.from(`%PDF-1.4 ${randomUUID()}`),
  });
  await expect(page.getByText("Comprobante subido")).toBeVisible();
  await page.getByRole("button", { name: "Reservar" }).click();
  const booking = page.getByRole("listitem").filter({ hasText: "2 personas" });
  await expect(booking).toContainText("2 personas: Corte y barba, Corte");
  await expect(booking).toContainText("$28.600");

  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.goto("/admin/bookings");
  const item = admin
    .getByRole("listitem")
    .filter({ has: admin.getByRole("heading", { name: customer.fullName }) });
  await expect(item).toContainText("2 personas: Corte y barba, Corte, suma");
  await expect(item).toContainText("$28.600");
  await item.getByRole("button", { name: "Confirmar: " }).click();
  await expect(admin.getByText("Confirmamos el turno")).toBeVisible();
  await context.close();
  await page.goto("/bookings");
  await expect(booking).toContainText("Confirmado");
});
