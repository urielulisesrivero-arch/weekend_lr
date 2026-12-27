import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";

const rows = "tbody tr";

test("an admin finds a customer and keeps the search after a change", async ({ page }) => {
  const customer = await createAccount();
  const code = customer.fullName.split(" ")[1]!;
  const phone = `+549117${Math.random().toString().slice(2, 9).padEnd(7, "0")}`;
  const { error } = await serviceClient()
    .from("profiles")
    .update({ full_name: `Íñigo ${code}`, phone })
    .eq("email", customer.email);
  if (error) throw error;
  await loginAsAdmin(page, await createAccount("admin"));

  await page.goto("/admin/users");
  const input = page.getByLabel("Buscar por nombre, teléfono o correo");
  const local = `11 ${phone.slice(6, 10)}-${phone.slice(10)}`;
  for (const text of [`${code} INIGO`, customer.email.toUpperCase(), local]) {
    await input.fill(text);
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(/search=/);
    await expect(input).toHaveValue(text);
    await expect(page.locator(rows)).toHaveCount(1);
    await expect(page.locator(rows)).toContainText(customer.email);
  }

  await page.getByRole("button", { name: "Dar de baja" }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByRole("button", { name: "Reactivar" })).toBeVisible();
  await expect(page.locator(rows)).toHaveCount(1);

  await input.fill(randomUUID());
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByText("No encontramos usuarios con esa búsqueda.")).toBeVisible();
  await page.getByRole("link", { name: "Ver todos" }).click();
  await expect(input).toHaveValue("");
  await expect(page.locator(rows).first()).toBeVisible();
});

test("an admin goes through the pages of a search", async ({ page }) => {
  // One more account than the 50 of a page.
  const people = await Promise.all(Array.from({ length: 51 }, () => createAccount()));
  const group = `Grupo${randomUUID().slice(0, 8)}`;
  const { error } = await serviceClient()
    .from("profiles")
    .update({ full_name: `Ana ${group}` })
    .in(
      "email",
      people.map((person) => person.email),
    );
  if (error) throw error;
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto(`/admin/users?search=${group}`);
  await expect(page.locator(rows)).toHaveCount(50);
  const seen = await page.locator(`${rows} td:nth-child(3)`).allTextContents();

  await page.getByRole("link", { name: "Siguientes" }).click();
  await expect(page.locator(rows)).toHaveCount(1);
  seen.push(...(await page.locator(`${rows} td:nth-child(3)`).allTextContents()));
  expect(seen.sort()).toEqual(people.map((person) => person.email).sort());
  await expect(page.getByRole("link", { name: "Siguientes" })).toHaveCount(0);

  await page.getByRole("link", { name: "Anteriores" }).click();
  await expect(page.locator(rows)).toHaveCount(50);
});

test("an admin is told when an account could not be deactivated", async ({ page }) => {
  const customer = await createAccount();
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto(`/admin/users?search=${customer.email}`);
  await page.getByRole("button", { name: "Dar de baja" }).click();
  // Meanwhile, the account stops existing.
  const supabase = serviceClient();
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", customer.email)
    .single<{ id: string }>();
  expect((await supabase.auth.admin.deleteUser(data!.id)).error).toBeNull();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText(`No pudimos dar de baja a ${customer.fullName}.`)).toBeVisible();
});

test("an admin reads everything about a customer without moving sideways", async ({ page }) => {
  const customer = await createAccount();
  await loginAsAdmin(page, await createAccount("admin"));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(`/admin/users?search=${customer.email}`);
  const user = page.getByRole("row").filter({ hasText: customer.email });
  await expect(user.getByRole("cell", { name: customer.email, exact: true })).toBeVisible();
  // On a card, the names of the columns go next to each fact.
  const label = (name: string) =>
    user
      .locator(`[data-label="${name}"]`)
      .evaluate((cell) => getComputedStyle(cell, "::before").content);
  for (const name of ["Teléfono", "Correo", "Rol", "Estado"]) {
    expect(await label(name)).toContain(name);
  }
  // A long email continues on the next line.
  const overflows = () =>
    page
      .getByRole("region", { name: "Usuarios" })
      .evaluate((region) =>
        [region, document.documentElement].some((e) => e.scrollWidth > e.clientWidth),
      );
  expect(await overflows()).toBe(false);
  expect(await user.evaluate((row) => row.getBoundingClientRect().height)).toBeLessThan(420);
  for (const button of ["Corregir fecha", "Dar de baja"]) {
    const box = await user.getByRole("button", { name: button }).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // On a computer, it is still a table.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("columnheader", { name: "Correo" })).toBeInViewport();
  expect(await label("Correo")).toBe("none");
});
