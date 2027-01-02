import { randomInt, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";

test("a customer completes a mission that an admin added", async ({ page, browser }) => {
  const name = `Siete turnos ${randomUUID().slice(0, 8)}`;
  // Other tests confirm bookings on the same database. None reaches seven, and the points tell this
  // mission from the one of the other project.
  const points = randomInt(1000, 10_000);
  const person = await createAccount();
  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Misiones");

  const add = page.getByRole("form", { name: "Agregar misión de turnos" });
  await add.getByLabel("Nombre").fill(name);
  await add.getByLabel("Turnos pagados").fill("0");
  await add.getByLabel("Puntos").fill(String(points));
  await add.getByLabel("Cada cuánto").selectOption({ label: "Una sola vez" });
  await add.getByRole("button").click();
  await expect(add.getByText("Escribe la cantidad de turnos, de 1 a 99.")).toBeVisible();
  await expect(add.getByLabel("Cada cuánto")).toHaveValue("once");
  await add.getByLabel("Turnos pagados").fill("8");
  await add.getByRole("button").click();
  await expect(add.getByRole("status")).toContainText(name);

  const edit = page.getByRole("form", { name: `Editar ${name}` });
  await expect(edit.getByLabel("Cada cuánto")).toHaveValue("once");
  await edit.getByLabel("Turnos pagados").fill("7");
  await edit.getByRole("button").click();
  await expect(edit.getByRole("status")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await loginAsCustomer(visitor, person);
  await visitor.goto("/points");
  const mission = visitor.getByRole("listitem").filter({ hasText: name });
  await expect(mission).toContainText(
    `+${points} puntos ${name} Una sola vez Llevas 0 de 7 turnos.`,
  );

  const supabase = serviceClient();
  const customer = await supabase.from("profiles").select("id").eq("email", person.email).single();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  const bookings = await supabase.from("bookings").insert(
    Array.from({ length: 7 }, (_, index) => ({
      customer_id: customer.data!.id,
      service_id: service.data!.id,
      booking_date: "2030-01-15",
      status: index < 6 ? "confirmed" : "pending",
      price_cents: 1500000,
      points: 100,
      receipt_path: `${customer.data!.id}/${randomUUID()}.pdf`,
    })),
  );
  expect(bookings.error).toBeNull();
  await visitor.reload();
  await expect(mission).toContainText("Llevas 6 de 7 turnos.");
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
    visitor.getByRole("listitem").filter({ hasText: `Misión cumplida, +${points} puntos` }),
  ).toBeVisible();

  await page.goto("/admin/missions");
  await page.getByRole("button", { name: `Desactivar ${name}` }).click();
  await expect(page.getByRole("button", { name: `Activar ${name}`, exact: true })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Mis puntos" })).toBeVisible();
  await expect(mission).toBeHidden();
});

test("an admin approves a mission that a customer did", async ({ page, browser }) => {
  const name = `Trae a un amigo ${randomUUID().slice(0, 8)}`;
  const person = await createAccount();
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/missions");
  const add = page.getByRole("form", { name: "Agregar misión que apruebas" });
  await expect(add.getByLabel("Turnos pagados")).toBeHidden();
  await add.getByLabel("Nombre").fill(name);
  await add.getByLabel("Puntos").fill("100");
  await add.getByRole("button").click();
  await expect(add.getByRole("status")).toContainText(name);

  const visitor = await (await browser.newContext()).newPage();
  await loginAsCustomer(visitor, person);
  await visitor.goto("/points");
  const mission = visitor.getByRole("listitem").filter({ hasText: name });
  const done = visitor.getByRole("button", { name: `Ya la cumplí: ${name}` });
  const request = page.getByRole("listitem").filter({ hasText: person.fullName });
  // The other accessibility tests may find no missions, nor requests to answer.
  await expect(done).toBeVisible();
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);
  for (const answer of ["Rechazar", "Aprobar"]) {
    await done.click();
    await expect(mission).toContainText("El local la está revisando.");
    await expect(visitor.getByText("Tienes 0 puntos")).toBeVisible();
    await page.reload();
    await expect(request).toContainText(name);
    await expect(request.getByRole("link", { name: "(WhatsApp)" })).toHaveAttribute(
      "href",
      "https://wa.me/5491123456789",
    );
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await request.getByRole("button", { name: answer }).click();
    await expect(request).toBeHidden();
    await visitor.reload();
  }
  await expect(mission).toContainText("¡Cumplida!");
  await expect(done).toBeHidden();
  await expect(visitor.getByText("Tienes 100 puntos")).toBeVisible();

  // Other tests use the same database, so the mission does not stay in their pages.
  await page.getByRole("button", { name: `Desactivar ${name}` }).click();
  await expect(page.getByRole("button", { name: `Activar ${name}`, exact: true })).toBeVisible();
});
