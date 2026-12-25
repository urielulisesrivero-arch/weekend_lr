import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer, serviceClient } from "./accounts";

test("a customer completes a mission that an admin added", async ({ page, browser }) => {
  const name = `Primer turno ${randomUUID().slice(0, 8)}`;
  const person = await createAccount();
  await loginAsAdmin(page, await createAccount("admin"));
  await page.getByRole("link", { name: "Misiones" }).click();

  const add = page.getByRole("form", { name: "Agregar misión" });
  await add.getByLabel("Nombre").fill(name);
  await add.getByLabel("Turnos pagados").fill("0");
  await add.getByLabel("Puntos").fill("75");
  await add.getByLabel("Cada cuánto").selectOption({ label: "Una sola vez" });
  await add.getByRole("button").click();
  await expect(add.getByText("Escribe la cantidad de turnos, de 1 a 99.")).toBeVisible();
  await expect(add.getByLabel("Cada cuánto")).toHaveValue("once");
  await add.getByLabel("Turnos pagados").fill("2");
  await add.getByRole("button").click();
  await expect(add.getByRole("status")).toContainText(name);

  const edit = page.getByRole("form", { name: `Editar ${name}` });
  await expect(edit.getByLabel("Cada cuánto")).toHaveValue("once");
  await edit.getByLabel("Turnos pagados").fill("1");
  await edit.getByRole("button").click();
  await expect(edit.getByRole("status")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await loginAsCustomer(visitor, person);
  await visitor.goto("/points");
  const mission = visitor.getByRole("listitem").filter({ hasText: name });
  await expect(mission).toContainText("75 puntos. Una sola vez. Llevas 0 de 1 turno.");

  const supabase = serviceClient();
  const customer = await supabase.from("profiles").select("id").eq("email", person.email).single();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  const booking = await supabase.from("bookings").insert({
    customer_id: customer.data!.id,
    service_id: service.data!.id,
    booking_date: "2030-01-15",
    price_cents: 1500000,
    points: 100,
    receipt_path: `${customer.data!.id}/${randomUUID()}.pdf`,
  });
  expect(booking.error).toBeNull();
  await page.goto("/admin/bookings");
  await page
    .getByRole("listitem")
    .filter({ hasText: person.fullName })
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(page.getByRole("listitem").filter({ hasText: person.fullName })).toBeHidden();

  await visitor.reload();
  await expect(mission).toContainText("¡Cumplida!");
  await expect(
    visitor.getByRole("listitem").filter({ hasText: "Misión cumplida, +75 puntos" }),
  ).toBeVisible();

  await page.goto("/admin/missions");
  await page.getByRole("button", { name: `Desactivar ${name}` }).click();
  await expect(page.getByRole("button", { name: `Activar ${name}`, exact: true })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Mis puntos" })).toBeVisible();
  await expect(mission).toBeHidden();
});
