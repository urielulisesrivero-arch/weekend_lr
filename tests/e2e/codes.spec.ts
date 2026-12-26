import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, givePoints, loginAsAdmin, loginAsCustomer, type Person } from "./accounts";

/** Redeems points from the page of the customer, and returns the code. */
async function redeem(page: Page, person: Person) {
  await givePoints(person, 400);
  await loginAsCustomer(page, person);
  await page.goto("/points");
  await page.getByRole("button", { name: "Canjear 20% de descuento" }).click();
  const message = await page.getByRole("status").filter({ hasText: "Tu código es" }).innerText();
  return /[A-Z0-9]{5}(?=\.)/.exec(message)![0];
}

async function check(admin: Page, code: string) {
  await admin.getByLabel("Código", { exact: true }).fill(code);
  await admin.getByRole("button", { name: "Comprobar" }).click();
}

test("an admin checks a code and uses it once", async ({ page, browser }) => {
  const customer = await createAccount();
  const code = await redeem(page, customer);

  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.getByRole("link", { name: "Códigos" }).click();
  await check(admin, code.toLowerCase());
  const result = admin.getByRole("region", { name: `Código ${code}` });
  await expect(result).toContainText(customer.fullName);
  await expect(result).toContainText("20% de descuento, por 400 puntos");
  await expect(
    result.getByRole("link", { name: `escribir a ${customer.fullName}` }),
  ).toHaveAttribute("href", "https://wa.me/5491123456789");
  await expect(result).toContainText("Listo para usar.");
  expect((await new AxeBuilder({ page: admin }).analyze()).violations).toEqual([]);

  // Another tab still offers the code after it is used.
  const old = await context.newPage();
  await old.goto(admin.url());
  await result.getByRole("button", { name: "Marcar como usado" }).click();
  await expect(result.getByRole("status")).toBeVisible();
  await expect(result).toContainText("Ya se usó.");
  await expect(result.getByRole("button")).toHaveCount(0);

  await old.getByRole("button", { name: "Devolver los puntos" }).click();
  await expect(old.getByText("Ese código ya se había usado o anulado.")).toBeVisible();
  await expect(old.getByText("Ya se usó.")).toBeVisible();
  await context.close();

  await page.goto("/points");
  await expect(page.getByText("Tienes 0 puntos.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: code })).toContainText("Usado");
});

test("an admin returns the points of a code that was not used", async ({ page, browser }) => {
  const customer = await createAccount();
  const code = await redeem(page, customer);

  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.goto(`/admin/codes?code=${code}`);
  await admin.getByRole("button", { name: "Devolver los puntos" }).click();
  await expect(admin.getByText("Devolvimos los 400 puntos al cliente.")).toBeVisible();
  await expect(admin.getByText("Anulado: se devolvieron los puntos.")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Marcar como usado" })).toHaveCount(0);
  await context.close();

  await page.goto("/points");
  await expect(page.getByText("Tienes 400 puntos.")).toBeVisible();
  await expect(page.getByText("Devolución de un canje")).toBeVisible();
});

test("a code used in a booking shows its day", async ({ page, browser }) => {
  const customer = await createAccount();
  const code = await redeem(page, customer);
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Corte: $15.000", exact: true }).check();
  await page.getByLabel("Descuento").selectOption({ label: `20% con el código ${code}` });
  await page.getByLabel("Día").selectOption({ index: 1 });
  const [year, month, day] = (await page.getByLabel("Día").inputValue()).split("-");
  await page.getByLabel("Comprobante").setInputFiles({
    name: "comprobante.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test"),
  });
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "$12.000" })).toBeVisible();

  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.goto(`/admin/codes?code=${code}`);
  await expect(
    admin.getByText(`Se usó al reservar el turno del ${day}/${month}/${year}.`),
  ).toBeVisible();
  await context.close();
});

test("a wrong code explains the problem", async ({ page }) => {
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/codes");
  await check(page, "AB1");
  await expect(page.getByText("El código tiene 5 letras o números.")).toBeVisible();
  await expect(page.getByLabel("Código", { exact: true })).toHaveValue("AB1");
  // Codes are random, so this one could exist only by an extreme coincidence.
  await check(page, "ZZZZZ");
  await expect(page.getByText("No existe ningún código ZZZZZ.")).toBeVisible();
});

test("a customer cannot open the codes page", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/admin/codes");
  await expect(page).toHaveURL(/\/profile$/);
});
