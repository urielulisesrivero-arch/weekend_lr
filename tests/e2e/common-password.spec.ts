import { expect, test } from "@playwright/test";
import {
  createAccount,
  loginAsCustomer,
  serviceClient,
  submitAppCode,
  submitLogin,
  type Person,
} from "./accounts";

/** Gives the person a password without the page, as an account from before the rule. */
async function setPassword(person: Person, password: string): Promise<Person> {
  const admin = serviceClient();
  const profile = await admin.from("profiles").select("id").eq("email", person.email).single();
  if (profile.error) throw profile.error;
  const { error } = await admin.auth.admin.updateUserById(profile.data.id, { password });
  if (error) throw error;
  return { ...person, password };
}

test("a customer who already had a common password still signs in", async ({ page }) => {
  await loginAsCustomer(page, await setPassword(await createAccount(), "12345678"));
});

test("an admin with a common password has to choose another one", async ({ page }) => {
  const admin = await createAccount("admin");
  await submitLogin(page, await setPassword(admin, "Weekend2026"));
  await expect(page.getByText("Tu contraseña es muy fácil de adivinar.")).toBeVisible();
  await page.goto("/admin/bookings");
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

  await submitLogin(page, await setPassword(admin, `${admin.password}-2`));
  await submitAppCode(page, admin);
  await expect(page.getByRole("heading", { name: "Turnos", exact: true })).toBeVisible();
});
