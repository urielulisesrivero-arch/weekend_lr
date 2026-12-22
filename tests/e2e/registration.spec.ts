import { expect, test, type Page } from "@playwright/test";
import { loginAsCustomer, newPerson, type Person } from "./accounts";

async function fillForm(page: Page, person: Person) {
  await page.goto("/register");
  await page.getByLabel("Nombre y apellido").fill(person.fullName);
  await page.getByLabel("Teléfono").fill(person.phone);
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Fecha de nacimiento").fill(person.birthDate);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
}

test("a customer checks their phone, registers, and can sign in again", async ({ page }) => {
  const person = newPerson();
  await fillForm(page, person);
  const dialog = page.getByRole("dialog", { name: "¿Este es tu número?" });
  await expect(dialog).toContainText("+54 9 11 2345 6789");
  await dialog.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  await expect(page.getByLabel("Nombre y apellido")).toHaveValue(person.fullName);
  await expect(page.getByLabel("Teléfono")).toHaveValue("+5491123456789");

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await loginAsCustomer(page, person);
});

test("an impossible phone shows a warning and creates nothing", async ({ page }) => {
  await fillForm(page, { ...newPerson(), phone: "12345" });
  await expect(page.getByText("Ese número no es válido.")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page).toHaveURL(/\/register$/);
});

test("a rejected form keeps what was typed", async ({ page }) => {
  const person = { ...newPerson(), fullName: "Ana" };
  await fillForm(page, person);
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByText("Ingresa tu nombre y apellido completos.")).toBeVisible();
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(person.email);
  await expect(page.getByLabel("Teléfono")).toHaveValue(person.phone);
});
