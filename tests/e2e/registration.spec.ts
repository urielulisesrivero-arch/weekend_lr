import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  createAccount,
  loginAsCustomer,
  newPerson,
  readCode,
  submitCode,
  submitLogin,
  type Person,
} from "./accounts";

const RESENT = "Si pasó un minuto desde el anterior, te enviamos otro código.";

async function fillForm(page: Page, person: Person) {
  await page.goto("/register");
  await page.getByLabel("Nombre y apellido").fill(person.fullName);
  await page.getByLabel("Teléfono").fill(person.phone);
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Fecha de nacimiento").fill(person.birthDate);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
}

async function register(page: Page, person: Person) {
  await fillForm(page, person);
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByRole("heading", { name: "Confirma tu correo" })).toBeVisible();
}

test("a customer checks their phone, registers, and can sign in again", async ({ page }) => {
  const person = newPerson();
  await fillForm(page, person);
  const dialog = page.getByRole("dialog", { name: "¿Este es tu número?" });
  await expect(dialog).toContainText("+54 9 11 2345 6789");
  await dialog.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByText(`Te enviamos un código a ${person.email}.`)).toBeVisible();
  // Next.js writes the title again after the answer, so for a moment there is none.
  await expect(page).toHaveTitle("Crear cuenta - Weekend");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await submitCode(page, await readCode(person));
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

test("a wrong code does not confirm the account, and another one can be sent", async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  const first = await readCode(person);
  await submitCode(page, "12345");
  await expect(page.getByText("Escribe los 6 números del código.")).toBeVisible();
  await submitCode(page, first === "000000" ? "000001" : "000000");
  await expect(page.getByText("El código no es correcto o ya venció.")).toBeVisible();

  // Two emails to the same person need a second between them, so the first try may send nothing.
  let second = "";
  await expect(async () => {
    await page.getByRole("button", { name: "Enviar otro código" }).click();
    await expect(page.getByText(RESENT)).toBeVisible();
    second = await readCode(person, first);
  }).toPass();
  await submitCode(page, first);
  // The message was already there. The field is empty again when the answer arrives.
  await expect(page.getByLabel("Código de 6 números")).toHaveValue("");
  await expect(page.getByText("El código no es correcto o ya venció.")).toBeVisible();
  await submitCode(page, second);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("an account without confirming asks for the code when signing in", async ({ page }) => {
  const person = newPerson();
  await register(page, person);
  await submitLogin(page, { ...person, password: "not-the-password" });
  await expect(page.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  await submitLogin(page, person);
  await expect(page.getByRole("heading", { name: "Confirma tu correo" })).toBeVisible();
  await submitCode(page, await readCode(person));
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("someone who used the email of another person cannot enter their account", async ({
  page,
  browser,
}) => {
  const owner = newPerson();
  const stranger = { ...newPerson(), email: owner.email, phone: "11 8765-4321" };
  const context = await browser.newContext();
  const strangerPage = await context.newPage();
  await register(strangerPage, stranger);
  const first = await readCode(owner);

  await expect(async () => register(page, owner)).toPass();
  await submitCode(page, await readCode(owner, first));
  await expect(page.getByLabel("Nombre y apellido")).toHaveValue(owner.fullName);
  await expect(page.getByLabel("Teléfono")).toHaveValue("+5491123456789");

  await submitLogin(strangerPage, stranger);
  await expect(strangerPage.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  await context.close();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await loginAsCustomer(page, owner);
});

test("a password that is easy to guess is not accepted", async ({ page }) => {
  const person = newPerson();
  for (const [password, notice] of [
    ["Argentina2022", "Es una contraseña fácil de adivinar."],
    ["25/05/1990", "Es una contraseña fácil de adivinar."],
    [person.email.toUpperCase(), "La contraseña no puede ser tu correo."],
  ] as const) {
    await fillForm(page, { ...person, password });
    await page.getByRole("button", { name: "Sí, es correcto" }).click();
    await expect(page.getByText(notice)).toBeVisible();
    await expect(page.getByText("Prueba con tres o cuatro palabras")).toBeVisible();
  }
  await register(page, person);
});

test("a mistake in the email can be corrected before confirming", async ({ page }) => {
  const person = newPerson();
  await register(page, { ...person, email: `wrong-${person.email}` });
  await page.getByRole("button", { name: "Cambiar el correo" }).click();
  await expect(page.getByLabel("Nombre y apellido")).toHaveValue(person.fullName);
  await expect(page.getByLabel("Fecha de nacimiento")).toHaveValue(person.birthDate);
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  await submitCode(page, await readCode(person));
  await expect(page.getByLabel("Correo electrónico")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("someone whose email was right can go back to the code that they already have", async ({
  page,
}) => {
  const person = newPerson();
  await register(page, person);
  await page.getByRole("button", { name: "Cambiar el correo" }).click();
  // Another mistake does not lose the code.
  await page.getByLabel("Nombre y apellido").fill("Ana");
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByText("Ingresa tu nombre y apellido completos.")).toBeVisible();
  await page.getByLabel("Nombre y apellido").fill(person.fullName);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByRole("heading", { name: "Confirma tu correo" })).toBeVisible();
  await submitCode(page, await readCode(person));
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("registering with the email of a customer changes nothing", async ({ page }) => {
  const customer = await createAccount();
  await register(page, { ...newPerson(), email: customer.email });
  // The same page as for everyone, so nobody can find out who is a customer.
  await expect(page.getByText("Si ya tenías una cuenta")).toBeVisible();
  await submitCode(page, "123456");
  await expect(page.getByText("El código no es correcto o ya venció.")).toBeVisible();
  await page.getByRole("button", { name: "Enviar otro código" }).click();
  await expect(page.getByText(RESENT)).toBeVisible();
  await loginAsCustomer(page, customer);
  await expect(page.getByLabel("Nombre y apellido")).toHaveValue(customer.fullName);
});
