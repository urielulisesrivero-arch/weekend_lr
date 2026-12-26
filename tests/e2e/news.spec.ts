import { expect, test, type Page } from "@playwright/test";
import {
  createAccount,
  loginAsCustomer,
  newPerson,
  readCode,
  serviceClient,
  submitCode,
  type Person,
} from "./accounts";

const ACCEPT = "Quiero recibir novedades y promociones";
const STOP = "Dejar de recibir novedades";

async function register(page: Page, person: Person, accept: boolean) {
  await page.goto("/register");
  await page.getByLabel("Nombre y apellido").fill(person.fullName);
  await page.getByLabel("Teléfono").fill(person.phone);
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Fecha de nacimiento").fill(person.birthDate);
  await page.getByLabel("Contraseña").fill(person.password);
  const checkbox = page.getByRole("checkbox", { name: ACCEPT });
  await expect(checkbox).not.toBeChecked();
  if (accept) await checkbox.check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
}

async function unsubscribeLink(person: Person) {
  const { data, error } = await serviceClient()
    .from("profiles")
    .select("unsubscribe_token")
    .eq("email", person.email)
    .single();
  if (error) throw error;
  return `/unsubscribe?token=${data.unsubscribe_token}`;
}

test("a customer accepts when registering and unsubscribes from the link of an email", async ({
  page,
  browser,
}) => {
  const person = newPerson();
  await register(page, person, true);
  await submitCode(page, await readCode(person));
  await expect(page.getByText("Las recibes por correo desde el")).toBeVisible();

  // Another browser, without a session.
  const context = await browser.newContext();
  const visitor = await context.newPage();
  await visitor.goto(await unsubscribeLink(person));
  // Opening the link changes nothing yet.
  await page.reload();
  await expect(page.getByText("Las recibes por correo desde el")).toBeVisible();
  await visitor.getByRole("button", { name: STOP }).click();
  await expect(visitor.getByText("Ya no vas a recibir novedades")).toBeVisible();
  await context.close();

  await page.reload();
  await expect(page.getByText("No las recibes.")).toBeVisible();
});

test("a customer registers without accepting and changes their mind", async ({ page }) => {
  const person = newPerson();
  await register(page, person, false);
  await submitCode(page, await readCode(person));
  await expect(page.getByText("No las recibes.")).toBeVisible();
  await page.getByRole("button", { name: ACCEPT }).click();
  await expect(page.getByText("Las recibes por correo desde el")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: STOP }).click();
  await expect(page.getByText("No las recibes.")).toBeVisible();
});

test("a rejected registration keeps the choice", async ({ page }) => {
  await register(page, { ...newPerson(), fullName: "Ana" }, true);
  await expect(page.getByText("Ingresa tu nombre y apellido completos.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: ACCEPT })).toBeChecked();
});

test("a broken link explains the problem", async ({ page }) => {
  for (const path of [
    "/unsubscribe",
    "/unsubscribe?token=abc",
    "/unsubscribe?token=00000000-0000-4000-8000-000000000000",
  ]) {
    await page.goto(path);
    await page.getByRole("button", { name: STOP }).click();
    await expect(page.getByText("Este enlace no es válido.")).toBeVisible();
  }
});

test("accounts created without the choice do not receive news", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await expect(page.getByText("No las recibes.")).toBeVisible();
});
