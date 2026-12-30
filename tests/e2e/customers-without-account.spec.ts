import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";

test("an admin adds a customer without an account and records their visits", async ({ page }) => {
  test.slow();
  const name = `Rosa ${randomUUID().slice(0, 8)}`;
  const admin = await createAccount("admin");
  await loginAsAdmin(page, admin);
  await openAdminSection(page, "Usuarios");
  await page.getByRole("link", { name: "Agregar cliente" }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Nombre y apellido").fill("Rosa");
  await page.getByRole("button", { name: "Agregar cliente" }).click();
  await expect(page.getByText("Ingresa el nombre y el apellido.")).toBeVisible();
  await page.getByLabel("Nombre y apellido").fill(name);
  await page.getByRole("button", { name: "Agregar cliente" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Agregamos al cliente.")).toBeVisible();
  await expect(page.getByText("Tiene 0 puntos.")).toBeVisible();

  // More points than any visit, so the first reward is within reach.
  const supabase = serviceClient();
  const customer = await supabase.from("profiles").select("id").eq("full_name", name).single();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  const past = await supabase.from("bookings").insert({
    customer_id: customer.data!.id,
    service_id: service.data!.id,
    booking_date: "2020-01-08",
    price_cents: 1_500_000,
    points: 400,
    pay_at_shop: true,
    status: "confirmed",
  });
  expect(past.error).toBeNull();
  const booking = await supabase
    .from("bookings")
    .select("id")
    .eq("customer_id", customer.data!.id)
    .single();
  const earned = await supabase.from("point_movements").insert({
    customer_id: customer.data!.id,
    booking_id: booking.data!.id,
    kind: "booking_earned",
    points: 400,
  });
  expect(earned.error).toBeNull();
  await page.reload();
  await expect(page.getByText("Tiene 400 puntos.")).toBeVisible();

  const record = page.getByRole("button", { name: "Cargar visita de hoy" });
  const accept = page.getByRole("button", { name: "Sí, continuar" });
  await expect(record).toBeDisabled();
  await page.getByLabel("Qué se hizo hoy").selectOption("Corte ($15.000)");
  await expect(page.getByText("Total: $15.000.")).toBeVisible();
  await page.getByLabel("Descuento", { exact: true }).selectOption({ label: "20% por 400 puntos" });
  await expect(page.getByText("Total: $12.000.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await record.click();
  await expect(page.getByRole("dialog")).toContainText("Corte, $12.000");
  await accept.click();
  await expect(page.getByText("Cargamos la visita.")).toBeVisible();
  // 100 points, or 200 on a Thursday.
  await expect(page.getByText(/^Tiene (1|2)00 puntos\.$/)).toBeVisible();
  await expect(page.getByText(`La cargó ${admin.fullName}.`)).toBeVisible();
  await expect(record).toBeDisabled();

  // Cancelling it as a booking would leave money in favor, so "Turnos" only leads to its page.
  await page.goto("/admin/bookings?view=upcoming");
  const ticket = page.getByRole("listitem").filter({ hasText: name });
  await expect(ticket).toContainText("Es una visita cargada en el panel.");
  await expect(ticket.getByRole("button")).toHaveCount(0);

  await ticket.getByRole("link", { name: `Ver las visitas de ${name}` }).click();
  await expect(page).toHaveURL(`/admin/users/${customer.data!.id}`);

  // The money in favor is next to the total.
  await expect(page.getByText("Tiene $5.000 a favor.")).toHaveCount(0);
  await page.getByLabel("Tiene plata a favor, o pagó lo que debía").check();
  await page.getByLabel("Monto en pesos").fill("5.000");
  await page.getByLabel("Nota", { exact: true }).fill("Dejó una seña.");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(
    page.getByRole("group", { name: "Cargar una visita" }).getByText("Tiene $5.000 a favor."),
  ).toBeVisible();

  // The second one of the day is noticed, and a mistake can be taken back.
  await page.getByLabel("Qué se hizo hoy").selectOption("Corte ($15.000)");
  await record.click();
  await expect(page.getByRole("dialog")).toContainText("hoy ya tiene una visita cargada");
  await page.getByRole("dialog").getByRole("button", { name: "Volver" }).click();
  await page.getByRole("button", { name: "Quitar" }).first().click();
  await accept.click();
  await expect(page.getByText("Quitamos la visita y sus puntos.")).toBeVisible();
  await expect(page.getByText("Tiene 400 puntos.")).toBeVisible();
  await expect(page.getByText("Quitada")).toBeVisible();

  await page.getByLabel("Teléfono (opcional)").fill("380 412-3456");
  await page.getByLabel("Fecha de nacimiento").fill("1950-03-01");
  await page.getByRole("button", { name: "Guardar datos" }).click();
  await expect(page.getByText("Guardamos los datos.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Fecha de nacimiento")).toHaveValue("1950-03-01");

  await page.goto(`/admin/users?search=${name.split(" ")[1]}`);
  const row = page.locator("tbody tr");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("400 puntos");
  await expect(row).toContainText("Sin cuenta en la página");
  await expect(row.getByRole("button", { name: "Dar de baja" })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await row.getByRole("link", { name: `Cargar visita de ${name}` }).click();

  await page.getByRole("button", { name: `Eliminar sus datos: ${name}` }).click();
  await accept.click();
  await expect(page.getByText("Eliminamos los datos del cliente.")).toBeVisible();
  const left = await supabase.from("profiles").select("id").eq("full_name", name);
  expect(left.data).toEqual([]);
});
