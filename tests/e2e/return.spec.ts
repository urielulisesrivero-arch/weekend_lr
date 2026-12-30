import { expect, test, type Page } from "@playwright/test";
import {
  createAccount,
  loginAsAdmin,
  loginAsCustomer,
  newPerson,
  readCode,
  serviceClient,
  submitAppCode,
  submitCode,
  type Person,
} from "./accounts";

/** Signs in from the page that is already open. */
async function signIn(page: Page, person: Person) {
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
}

test("signing in opens the page that the visitor wanted", async ({ page }) => {
  const person = await createAccount();
  await page.goto("/bookings/new");
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  // A mistake does not lose the page.
  await signIn(page, { ...person, password: "not-the-password" });
  await expect(page.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Reservar un turno" })).toBeVisible();
  await expect(page).toHaveURL(/\/bookings\/new$/);
});

test("signing in keeps the filters of the page", async ({ page }) => {
  await page.goto("/admin/bookings?view=history");
  const admin = await createAccount("admin");
  await signIn(page, admin);
  await submitAppCode(page, admin);
  await expect(page).toHaveURL(/\/admin\/bookings\?view=history$/);
});

test("a new customer also gets to the page that they wanted", async ({ page }) => {
  const person = newPerson();
  await page.goto("/points");
  await page.getByRole("link", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre y apellido").fill(person.fullName);
  await page.getByLabel("Teléfono").fill(person.phone);
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Fecha de nacimiento").fill(person.birthDate);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  await submitCode(page, await readCode(person));
  await expect(page.getByRole("heading", { name: "Mis puntos" })).toBeVisible();
});

test("a link cannot send people to another site", async ({ page, baseURL }) => {
  const person = await createAccount();
  await page.goto("/login?next=//example.com/login");
  await signIn(page, person);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  // Now with a session, which skips the form.
  for (const next of [
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "/.//example.com",
  ]) {
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await expect(page, next).toHaveURL(`${baseURL}/profile`);
  }
});

test("a customer who wanted a page of the panel gets to their account", async ({ page }) => {
  await page.goto("/admin/users");
  await signIn(page, await createAccount());
  await expect(page).toHaveURL(/\/profile$/);
});

test("people with a session are not asked to sign in", async ({ page, browser }) => {
  await loginAsCustomer(page, await createAccount());
  const context = await browser.newContext();
  const adminPage = await context.newPage();
  await loginAsAdmin(adminPage, await createAccount("admin"));
  for (const path of ["/login", "/register"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/profile$/);
    await adminPage.goto(path);
    await expect(adminPage).toHaveURL(/\/admin\/bookings$/);
  }
  await context.close();
});

test("a deactivated account sees its notice, not a loop", async ({ page }) => {
  const person = await createAccount();
  await loginAsCustomer(page, person);
  const { error } = await serviceClient()
    .from("profiles")
    .update({ active: false })
    .eq("email", person.email);
  if (error) throw error;
  for (const path of ["/bookings", "/login", "/login?next=/bookings"]) {
    await page.goto(path);
    await expect(page.getByText("Tu cuenta está dada de baja.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeVisible();
  }
});

test("a visitor books from the home page after signing in", async ({ page }) => {
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Weekend map" }),
  );
  await page.goto("/");
  await page.getByRole("link", { name: "Reservar un turno" }).first().click();
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  // Someone without an account keeps the page too.
  await expect(page.getByRole("link", { name: "Crear cuenta" })).toHaveAttribute(
    "href",
    "/register?next=%2Fbookings%2Fnew",
  );
  await signIn(page, await createAccount());
  await expect(page.getByRole("heading", { name: "Reservar un turno" })).toBeVisible();
});
