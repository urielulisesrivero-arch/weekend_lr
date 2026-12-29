import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  appCode,
  createAccount,
  loginAsAdmin,
  loginAsCustomer,
  otherDevice,
  submitAppCode,
  submitLogin,
} from "./accounts";

const PANEL = ["bookings", "users", "services", "schedule", "settings", "points", "news"];

const expectPanel = (page: Page) =>
  expect(page.getByRole("heading", { name: "Turnos", exact: true })).toBeVisible();

const expectNoProblems = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

test("a new admin adds their app before entering the panel", async ({ page }) => {
  const admin = await createAccount("new admin");
  await submitLogin(page, admin);
  const show = page.getByRole("button", { name: "Mostrar el código QR" });
  await expect(show).toBeVisible();
  await expect(page).toHaveTitle("Verificación en dos pasos - Weekend");
  await expectNoProblems(page);
  await show.click();

  const image = page.getByRole("img", { name: "Código QR para la aplicación" });
  await expect(image).toBeVisible();
  const width = () => image.evaluate((element: HTMLImageElement) => element.naturalWidth);
  await expect.poll(width).toBeGreaterThan(0);
  // Each time it shows another key, and the phone keeps the previous one.
  await expect(page.getByText("Solo sirve este código QR.")).toBeVisible();
  await expectNoProblems(page);
  const key = page.locator(".app-key");
  const previous = await key.innerText();
  // Someone who closed the app by mistake can start again.
  await page.getByRole("button", { name: "Mostrar otro código QR" }).click();
  await expect(key).not.toHaveText(previous);
  const appKey = await key.innerText();
  await expect(page.getByRole("link", { name: "Abrir la aplicación" })).toHaveAttribute(
    "href",
    new RegExp(`^otpauth://totp/.*secret=${appKey}`),
  );

  const field = page.getByLabel("Código de 6 números");
  const enter = page.getByRole("button", { name: "Activar y entrar" });
  await field.fill("123");
  await enter.click();
  await expect(page.getByText("Escribe los 6 números del código.")).toBeVisible();
  await field.fill(appCode(previous));
  await enter.click();
  await expect(page.getByText("El código no es correcto.")).toBeVisible();
  await field.fill(appCode(appKey));
  await enter.click();
  await expectPanel(page);

  // From then on, it only asks for the code.
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await loginAsAdmin(page, { ...admin, appKey });
});

test("an admin cannot use the panel with only the password", async ({ page }) => {
  const admin = await createAccount("admin");
  await submitLogin(page, admin);
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  await expectNoProblems(page);
  for (const path of PANEL.map((name) => `/admin/${name}`)) {
    await page.goto(path);
    await expect(page).toHaveURL(`/second-step?${new URLSearchParams({ next: path })}`);
  }
  // The sign-in page also takes them to the step that is missing.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/second-step/);
  // Their own account works like the one of a customer.
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  await expect(page.getByText("Avisos de turnos")).toHaveCount(0);

  await page.getByRole("link", { name: "Panel de admin" }).click();
  await submitAppCode(page, admin);
  await expectPanel(page);
  await page.goto("/second-step");
  await expectPanel(page);
});

test("an admin whose session was closed while they had to write the code signs in again", async ({
  page,
}) => {
  const admin = await createAccount("admin");
  await submitLogin(page, admin);
  const enter = page.getByRole("button", { name: "Entrar", exact: true });
  await expect(enter).toBeVisible();
  // This link does nothing to a session that is still open.
  await page.goto("/second-step/expired");
  await expect(enter).toBeVisible();

  // It is what happens when someone removes the app of a lost phone.
  const { auth } = otherDevice();
  expect((await auth.signInWithPassword(admin)).error).toBeNull();
  expect((await auth.signOut({ scope: "global" })).error).toBeNull();
  await page.goto("/second-step?next=/admin/users");
  await expect(page).toHaveURL(`/login?${new URLSearchParams({ next: "/admin/users" })}`);
  await expect(page.getByLabel("Correo electrónico")).toBeVisible();
  await loginAsAdmin(page, admin);
});

test("customers are never asked for a second step", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/second-step");
  await expect(page).toHaveURL(/\/profile$/);
});
