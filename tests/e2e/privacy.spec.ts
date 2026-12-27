import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  createAccount,
  givePoints,
  loginAsAdmin,
  loginAsCustomer,
  serviceClient,
  submitLogin,
} from "./accounts";

test("people can read about their data before they register, and from their profile", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByRole("link", { name: "Privacidad" }).click();
  await expect(page.getByRole("heading", { name: "Privacidad" })).toBeVisible();
  await expect(page.getByText("Fecha de nacimiento:")).toBeVisible();
  await loginAsCustomer(page, await createAccount());
  await page.getByRole("link", { name: /^Privacidad/ }).click();
  await expect(page.getByRole("heading", { name: "Privacidad" })).toBeVisible();
});

test("an admin deletes the data of a customer, and the booking stays", async ({
  page,
  browser,
}) => {
  const customer = await createAccount();
  await givePoints(customer, 100);
  const supabase = serviceClient();
  const profile = await supabase.from("profiles").select("id").eq("email", customer.email).single();
  const { id } = profile.data!;
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  const pending = await supabase
    .from("bookings")
    .insert({
      customer_id: id,
      service_id: service.data!.id,
      booking_date: "2031-01-16",
      price_cents: 1500000,
      points: 100,
      receipt_path: `${id}/${randomUUID()}.pdf`,
    })
    .select("id")
    .single();
  expect(pending.error).toBeNull();
  const context = await browser.newContext();
  const customerPage = await context.newPage();
  await loginAsCustomer(customerPage, customer);

  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto(`/admin/users?search=${customer.email}`);
  await page.getByRole("link", { name: `Saldo y notas de ${customer.email}` }).click();
  const erase = async () => {
    await page.getByRole("button", { name: `Eliminar sus datos: ${customer.email}` }).click();
    await page.getByRole("button", { name: "Sí, continuar" }).click();
  };
  await erase();
  await expect(page.getByText("Tiene un turno pendiente o confirmado.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await supabase.from("bookings").update({ status: "cancelled" }).eq("id", pending.data!.id);
  await erase();
  await expect(page.getByText("Eliminamos los datos del cliente.")).toBeVisible();
  await page.goto(`/admin/users?search=${customer.email}`);
  await expect(page.getByText("No encontramos usuarios con esa búsqueda.")).toBeVisible();

  // The latest day goes first.
  await page.goto("/admin/bookings?view=history");
  await expect(
    page.getByRole("heading", { name: "Jueves 16/01/2031: cliente eliminado" }).first(),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // The open session stops working, and so does the password.
  await customerPage.goto("/profile");
  await expect(customerPage).toHaveURL(/\/login/);
  await submitLogin(customerPage, customer);
  await expect(customerPage.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  await context.close();
});

test("the account of an admin cannot be deleted", async ({ page }) => {
  const admin = await createAccount("admin");
  const { data } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", admin.email)
    .single();
  await loginAsAdmin(page, admin);
  await page.goto(`/admin/users/${data!.id}`);
  await expect(page.getByRole("heading", { name: "Historial" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Eliminar/ })).toHaveCount(0);
});
