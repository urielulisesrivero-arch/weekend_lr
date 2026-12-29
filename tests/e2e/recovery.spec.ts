import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  accountEmails,
  appCode,
  createAccount,
  loginAsCustomer,
  newPerson,
  otherDevice,
  readCode,
  serviceClient,
  submitLogin,
  type Person,
} from "./accounts";

const WRONG_CODE = "El código no es correcto o ya venció.";

/** From the sign-in page. */
async function askForCode(page: Page, email: string) {
  await page.getByRole("link", { name: "Olvidé mi contraseña" }).click();
  // Both pages have a field for the email.
  await expect(page.getByRole("heading", { name: "Recuperar la contraseña" })).toBeVisible();
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviar el código" }).click();
  await expect(
    page.getByText(`Si hay una cuenta con ${email}, te enviamos un código.`),
  ).toBeVisible();
}

async function changePassword(page: Page, code: string, password: string) {
  await page.getByLabel("Código de 6 números").fill(code);
  await page.getByLabel("Contraseña nueva").fill(password);
  await page.getByRole("button", { name: "Cambiar mi contraseña" }).click();
}

/** The code of the app, for the accounts that have one. */
async function submitNewCode(page: Page, code: string) {
  await page.getByLabel("Código de 6 números").fill(code);
  await page.getByRole("button", { name: "Cambiar mi contraseña" }).click();
}

/** They would be different for someone with an account, which tells who is a customer. */
async function expectNoCookies(page: Page) {
  const cookies = await page.context().cookies();
  expect(cookies.filter(({ name }) => name.startsWith("sb-"))).toEqual([]);
}

const renewed = (person: Person) => ({ ...person, password: `new-${person.password}` });

test("a customer who forgot their password chooses another one", async ({ page }) => {
  const person = await createAccount();
  const other = otherDevice();
  expect((await other.auth.signInWithPassword(person)).error).toBeNull();

  await page.goto("/login");
  await askForCode(page, person.email);
  await expect(page).toHaveTitle("Recuperar la contraseña - Weekend");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expectNoCookies(page);
  const code = await readCode(person);
  const changed = renewed(person);
  await changePassword(page, code, changed.password);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  await expect(page.getByLabel("Nombre y apellido")).toHaveValue(person.fullName);
  await expect
    .poll(async () => (await accountEmails(person))[0]?.Subject)
    .toBe("Cambió tu contraseña de Weekend");
  // Whoever had entered with the previous password is out.
  expect((await other.auth.refreshSession()).error).not.toBeNull();

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await submitLogin(page, person);
  await expect(page.getByText("El correo o la contraseña no son correctos.")).toBeVisible();

  // The code works only once.
  await page.goto("/login");
  await askForCode(page, person.email);
  await changePassword(page, code, `again-${person.password}`);
  await expect(page.getByText(WRONG_CODE)).toBeVisible();
  await loginAsCustomer(page, changed);
});

test("an admin recovers their password and enters their panel", async ({ page }) => {
  const admin = await createAccount("admin");
  await page.goto("/login");
  await askForCode(page, admin.email);
  const changed = renewed(admin);
  await changePassword(page, await readCode(admin), changed.password);
  // The email alone neither changes the password nor opens the panel.
  await expect(page.getByText("Ahora escribe el código que muestra para Weekend")).toBeVisible();
  const other = otherDevice();
  expect((await other.auth.signInWithPassword(admin)).error).toBeNull();
  const visit = await page.context().newPage();
  await visit.goto("/admin/bookings");
  await expect(visit).toHaveURL(/\/second-step\?/);
  await visit.close();

  const code = appCode(admin.appKey!);
  await submitNewCode(page, code === "000000" ? "000001" : "000000");
  await expect(page.getByText("El código no es correcto.")).toBeVisible();
  await submitNewCode(page, appCode(admin.appKey!));
  await expect(page.getByRole("heading", { name: "Turnos", exact: true })).toBeVisible();
  expect((await other.auth.signInWithPassword(changed)).error).toBeNull();
});

test("an admin asks for another email while the page asks for the code of the app", async ({
  page,
}) => {
  const admin = await createAccount("admin");
  await page.goto("/login");
  await askForCode(page, admin.email);
  const changed = renewed(admin);
  const first = await readCode(admin);
  await changePassword(page, first, changed.password);
  // The local Supabase asks to wait one second between emails.
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Pedir otro código por correo" }).click();
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(admin.email);
  await page.getByRole("button", { name: "Enviar el código" }).click();
  await changePassword(page, await readCode(admin, first), changed.password);
  // Both steps have a field and a button with the same names.
  await expect(page.getByText("Ahora escribe el código que muestra para Weekend")).toBeVisible();
  await submitNewCode(page, appCode(admin.appKey!));
  await expect(page.getByRole("heading", { name: "Turnos", exact: true })).toBeVisible();
});

test("an admin without the app recovers their password and then adds it", async ({ page }) => {
  const admin = await createAccount("new admin");
  await page.goto("/login");
  await askForCode(page, admin.email);
  await changePassword(page, await readCode(admin), renewed(admin).password);
  await expect(page.getByRole("button", { name: "Mostrar el código QR" })).toBeVisible();
});

test("a mistake does not use up the code", async ({ page }) => {
  const person = await createAccount();
  await page.goto("/login");
  await askForCode(page, person.email);
  const code = await readCode(person);
  await changePassword(page, code, "abc1234");
  await expect(page.getByText("La contraseña debe tener al menos 8 caracteres.")).toBeVisible();
  await expect(page.getByLabel("Código de 6 números")).toHaveValue(code);
  await changePassword(page, code, "ñ".repeat(37));
  await expect(page.getByText("La contraseña es demasiado larga.")).toBeVisible();
  await expect(page.getByLabel("Código de 6 números")).toHaveValue(code);
  await changePassword(page, code, "Contraseña123");
  await expect(page.getByText("Es una de las contraseñas más usadas.")).toBeVisible();
  await expect(page.getByLabel("Código de 6 números")).toHaveValue(code);
  await changePassword(page, code, person.email);
  await expect(page.getByText("La contraseña no puede ser tu correo.")).toBeVisible();
  await expect(page.getByLabel("Código de 6 números")).toHaveValue(code);
  await changePassword(page, code === "000000" ? "000001" : "000000", renewed(person).password);
  await expect(page.getByText(WRONG_CODE)).toBeVisible();
  await changePassword(page, code, renewed(person).password);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("an email without an account gets the same answers", async ({ page }) => {
  const nobody = newPerson();
  await page.goto("/login");
  await askForCode(page, nobody.email);
  await page.getByRole("button", { name: "Enviar otro código" }).click();
  await expect(page.getByText("Si pasó un minuto desde el anterior")).toBeVisible();
  await expectNoCookies(page);
  await changePassword(page, "123456", nobody.password);
  await expect(page.getByText(WRONG_CODE)).toBeVisible();

  // Someone who wrote another address by mistake can go back.
  const person = await createAccount();
  await page.getByRole("button", { name: "Cambiar el correo" }).click();
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(nobody.email);
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByRole("button", { name: "Enviar el código" }).click();
  await changePassword(page, await readCode(person), renewed(person).password);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("a deactivated account cannot enter by recovering the password", async ({ page }) => {
  const person = await createAccount();
  const profiles = serviceClient().from("profiles");
  expect((await profiles.update({ active: false }).eq("email", person.email)).error).toBeNull();
  await page.goto("/login");
  await askForCode(page, person.email);
  await changePassword(page, await readCode(person), renewed(person).password);
  await expect(page.getByText("Tu cuenta está dada de baja.")).toBeVisible();
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/login/);
});

test("the page that the person wanted opens after recovering the password", async ({ page }) => {
  const person = await createAccount();
  await page.goto("/points");
  await askForCode(page, person.email);
  await changePassword(page, await readCode(person), renewed(person).password);
  await expect(page.getByRole("heading", { name: "Mis puntos" })).toBeVisible();
});

test("choosing the same password also closes the other sessions", async ({ page }) => {
  const person = await createAccount();
  const other = otherDevice();
  expect((await other.auth.signInWithPassword(person)).error).toBeNull();
  await page.goto("/login");
  await askForCode(page, person.email);
  await changePassword(page, await readCode(person), person.password);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  expect((await other.auth.refreshSession()).error).not.toBeNull();
});

test("whoever registered the email of another person loses the account", async ({ page }) => {
  const owner = newPerson();
  const stranger = otherDevice();
  const { error } = await stranger.auth.signUp({
    email: owner.email,
    password: owner.password,
    options: {
      data: { full_name: owner.fullName, phone: "+5491123456789", birth_date: owner.birthDate },
    },
  });
  expect(error).toBeNull();
  const first = await readCode(owner);
  await page.goto("/login");
  await askForCode(page, owner.email);
  await changePassword(page, await readCode(owner, first), renewed(owner).password);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  expect((await stranger.auth.signInWithPassword(owner)).error?.code).toBe("invalid_credentials");
});

test("an open session is not enough to change the password without the page", async () => {
  const person = await createAccount();
  const { password } = renewed(person);
  const { auth } = otherDevice();
  expect((await auth.signInWithPassword(person)).error).toBeNull();
  const change = async (current_password?: string) =>
    (await auth.updateUser({ password, current_password })).error?.code;
  expect(await change()).toBe("current_password_required");
  expect(await change(password)).toBe("current_password_invalid");
  expect((await otherDevice().auth.signInWithPassword(person)).error).toBeNull();
  expect(await change(person.password)).toBeUndefined();
});

test("the profile follows the email of the account", async () => {
  const person = await createAccount();
  const supabase = serviceClient();
  const profile = await supabase.from("profiles").select("id").eq("email", person.email).single();
  const email = `new-${person.email}`;
  const change = await supabase.auth.admin.updateUserById(profile.data!.id, { email });
  expect(change.error).toBeNull();
  const { data } = await supabase.from("profiles").select("email").eq("id", profile.data!.id);
  expect(data).toEqual([{ email }]);
});
