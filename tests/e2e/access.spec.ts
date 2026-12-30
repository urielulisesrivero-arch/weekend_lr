import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer, submitLogin } from "./accounts";

for (const path of [
  "/profile",
  "/bookings",
  "/bookings/new",
  "/points",
  "/admin/bookings",
  "/admin/users",
  "/admin/services",
  "/admin/schedule",
  "/admin/settings",
  "/admin/points",
  "/admin/changes",
]) {
  test(`visitors are sent from ${path} to sign in`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(`/login?${new URLSearchParams({ next: path })}`);
  });
}

test("a wrong password is refused", async ({ page }) => {
  const person = await createAccount();
  await submitLogin(page, { ...person, password: "not-the-password" });
  await expect(page.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
});

test("a customer cannot open the admin panel", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  for (const path of [
    "/admin/bookings",
    "/admin/users",
    "/admin/users/new",
    "/admin/services",
    "/admin/schedule",
    "/admin/settings",
    "/admin/points",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/profile$/);
  }
});

test("a customer corrects their phone", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.getByLabel("Teléfono").fill("11 8765-4321");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByText("Guardamos tus datos.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Teléfono")).toHaveValue("+5491187654321");
});

test("an admin deactivates and reactivates a customer", async ({ page, browser }) => {
  const customer = await createAccount();
  const customerContext = await browser.newContext();
  const customerPage = await customerContext.newPage();
  await loginAsCustomer(customerPage, customer);

  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto(`/admin/users?search=${customer.email}`);
  const row = page.getByRole("row", { name: customer.email });
  await row.getByRole("button", { name: "Dar de baja" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(`Dar de baja: ${customer.fullName}`);
  await expect(dialog).toContainText(customer.email);
  await expect(dialog).not.toContainText("No se puede deshacer");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // A tap by mistake changes nothing.
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(dialog).toBeHidden();
  await customerPage.reload();
  await expect(customerPage.getByRole("heading", { name: "Mi perfil" })).toBeVisible();

  await row.getByRole("button", { name: "Dar de baja" }).click();
  await dialog.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText(`Dimos de baja a ${customer.fullName}.`)).toBeVisible();
  await expect(row).toContainText("De baja");

  // The open session stops working, and so does a new sign-in.
  await customerPage.goto("/profile");
  await expect(customerPage.getByText("Tu cuenta está dada de baja.")).toBeVisible();
  await submitLogin(customerPage, customer);
  // The page already shows the notice, so this waits for the one that answers the form.
  await expect(customerPage.locator("form").getByRole("alert")).toHaveText(
    "Tu cuenta está dada de baja. Comunícate con la barbería.",
  );

  await row.getByRole("button", { name: "Reactivar" }).click();
  await expect(page.getByText(`Reactivamos a ${customer.fullName}.`)).toBeVisible();
  await expect(row).toContainText("Activo");
  await loginAsCustomer(customerPage, customer);
  await customerContext.close();
});
