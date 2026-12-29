import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  appCode,
  createAccount,
  loginAsAdmin,
  loginAsCustomer,
  otherDevice,
  type Person,
} from "./accounts";

const CLOSE = "Cerrar la sesión en todos los dispositivos";

/** With the second step of an admin. Without it, Supabase closes it when they do it elsewhere. */
async function signInElsewhere(person: Person) {
  const device = otherDevice();
  const { data, error } = await device.auth.signInWithPassword(person);
  if (error) throw error;
  if (person.appKey) {
    const factorId = data.user.factors![0]!.id;
    const code = appCode(person.appKey);
    const verified = await device.auth.mfa.challengeAndVerify({ factorId, code });
    if (verified.error) throw verified.error;
  }
  return device;
}

async function closeEverywhere(page: Page) {
  await page.goto("/profile");
  await page.getByRole("button", { name: CLOSE }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
}

for (const role of ["customer", "admin"] as const) {
  test(`a person closes the session of all their devices (${role})`, async ({ page }) => {
    const person = await createAccount(role);
    const other = await signInElsewhere(person);
    const stranger = await signInElsewhere(await createAccount());
    await (role === "admin" ? loginAsAdmin : loginAsCustomer)(page, person);

    // Closing only this one leaves the other open.
    await page.goto("/profile");
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
    expect((await other.auth.refreshSession()).error).toBeNull();

    await (role === "admin" ? loginAsAdmin : loginAsCustomer)(page, person);
    await page.goto("/profile");
    await page.getByRole("button", { name: CLOSE }).click();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole("button", { name: "Volver" }).click();
    expect((await other.auth.refreshSession()).error).toBeNull();

    await closeEverywhere(page);
    await expect(page.getByText("Cerramos tu sesión en todos los dispositivos.")).toBeVisible();
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
    expect((await other.auth.refreshSession()).error).not.toBeNull();
    expect((await stranger.auth.refreshSession()).error).toBeNull();
  });
}

test("a session that was already closed does not say that it closed the others", async ({
  page,
}) => {
  const person = await createAccount();
  const other = await signInElsewhere(person);
  await loginAsCustomer(page, person);
  const tab = await page.context().newPage();
  await tab.goto("/profile");
  await tab.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(tab.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

  const askAndExpectLogin = async () => {
    await page.getByRole("button", { name: CLOSE }).click();
    await page.getByRole("button", { name: "Sí, continuar" }).click();
    await expect(page.getByText("Vuelve a entrar para cerrarla en todos")).toBeVisible();
    await expect(page.getByText("Cerramos tu sesión")).toHaveCount(0);
  };
  await askAndExpectLogin();
  expect((await other.auth.refreshSession()).error).toBeNull();

  // Signing in opens the profile, to do it now.
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();

  // Now another device closed it, and this browser still has its cookies.
  expect((await other.auth.signOut({ scope: "others" })).error).toBeNull();
  await askAndExpectLogin();
  expect((await other.auth.refreshSession()).error).toBeNull();
});
