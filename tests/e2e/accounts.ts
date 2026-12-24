import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

export function newPerson() {
  const id = randomUUID();
  return {
    fullName: `Ana ${id.slice(0, 8)}`,
    phone: "11 2345-6789",
    email: `ana-${id}@example.com`,
    birthDate: "2000-05-20",
    password: `test-${id}`,
  };
}
export type Person = ReturnType<typeof newPerson>;

/** Skips row-level security. Needs the secret key of a test project. */
export function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("E2E tests create accounts, so they only run against a local Supabase");
  }
  return createClient(url, process.env.SUPABASE_SECRET_KEY ?? "", {
    auth: { persistSession: false },
  });
}

/** Creates an account without the UI. */
export async function createAccount(role: "customer" | "admin" = "customer") {
  const supabase = serviceClient();
  const person = newPerson();
  const { data, error } = await supabase.auth.admin.createUser({
    email: person.email,
    password: person.password,
    email_confirm: true,
    user_metadata: {
      full_name: person.fullName,
      phone: "+5491123456789",
      birth_date: person.birthDate,
    },
  });
  if (error) throw error;
  if (role === "admin") {
    const update = await supabase.from("profiles").update({ role }).eq("id", data.user.id);
    if (update.error) throw update.error;
  }
  return person;
}

export async function submitLogin(page: Page, person: Person) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
}

export async function loginAsCustomer(page: Page, person: Person) {
  await submitLogin(page, person);
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
}

export async function loginAsAdmin(page: Page, person: Person) {
  await submitLogin(page, person);
  await expect(page.getByRole("heading", { name: "Usuarios registrados" })).toBeVisible();
}
