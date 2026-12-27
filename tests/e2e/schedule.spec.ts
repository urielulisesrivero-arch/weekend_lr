import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin } from "./accounts";
import { openAdminSection } from "./admin-section";

test("an admin changes a day and closes a date, and the home page shows it", async ({
  page,
}, testInfo) => {
  // The projects run at the same time on one database, so each one uses its own day.
  const isPhone = testInfo.project.name === "phone";
  const day = isPhone ? "Domingo" : "Lunes";
  const [date, shown] = isPhone ? ["2035-05-01", "01/05/2035"] : ["2035-12-25", "25/12/2035"];

  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Días y horarios");
  const form = page.getByRole("form", { name: day });
  const save = form.getByRole("button", { name: "Guardar" });
  await form.getByLabel("Abierto").check();
  await form.getByLabel("Abre", { exact: true }).fill("10:30");
  await form.getByLabel("Cierra", { exact: true }).fill("09:00");
  await save.click();
  await expect(form.getByText("Debe cerrar después de abrir.")).toBeVisible();
  await expect(form.getByLabel("Abierto")).toBeChecked();

  await form.getByLabel("Cierra", { exact: true }).fill("13:30");
  await save.click();
  await expect(form.getByRole("status")).toBeVisible();
  await expect(form.getByLabel("Abierto")).toBeChecked();
  await expect(form.getByLabel("Cierra", { exact: true })).toHaveValue("13:30");

  const close = page.getByRole("form", { name: "Cerrar una fecha" });
  await close.getByLabel("Fecha").fill(date);
  await close.getByLabel("Motivo").fill("Feriado");
  await close.getByRole("button").click();
  const reopen = page.getByRole("button", { name: `Volver a abrir el ${shown}` });
  await expect(reopen).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(`${day}: 10:30 a 13:30`)).toBeVisible();
  await expect(page.getByText(shown)).toBeVisible();

  await page.goto("/admin/schedule");
  await reopen.click();
  await expect(reopen).toBeHidden();
  await form.getByLabel("Abierto").uncheck();
  await save.click();
  await expect(form.getByRole("status")).toBeVisible();
  await expect(form.getByLabel("Abierto")).not.toBeChecked();
  await page.goto("/");
  await expect(page.getByText(`${day}: Cerrado`)).toBeVisible();
});

test("an admin opens a single date, and customers can book it", async ({ page }, testInfo) => {
  // The last dates that customers can book, so other tests do not choose them.
  const daysAhead = testInfo.project.name === "phone" ? 28 : 29;
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(Date.now() + daysAhead * 86_400_000);
  const shown = date.split("-").reverse().join("/");

  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Días y horarios");
  const form = page.getByRole("form", { name: "Abrir una fecha" });
  const save = form.getByRole("button", { name: "Abrir esta fecha" });
  await form.getByLabel("Fecha").fill(date);
  await form.getByLabel("Abre", { exact: true }).fill("10:05");
  await save.click();
  await expect(form.getByText("Escribe a qué hora cierra.")).toBeVisible();
  await form.getByLabel("Cierra", { exact: true }).fill("12:55");
  await save.click();
  const remove = page.getByRole("button", { name: new RegExp(`Quitar .* ${shown}`) });
  await expect(remove).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(`${shown}: 10:05 a 12:55`)).toBeVisible();
  await page.goto("/bookings/new");
  await page.getByLabel("Día").selectOption(date);
  await expect(page.getByText("10:05 a 12:55")).toBeVisible();

  // A closed date wins, and the list of special dates says so.
  await page.goto("/admin/schedule");
  const special = page.getByRole("listitem").filter({ has: remove });
  await expect(special).not.toContainText("(cerrada)");
  const close = page.getByRole("form", { name: "Cerrar una fecha" });
  await close.getByLabel("Fecha").fill(date);
  await close.getByLabel("Motivo").fill("Feriado");
  await close.getByRole("button").click();
  await expect(special).toContainText("(cerrada)");
  await page.getByRole("button", { name: `Volver a abrir el ${shown}` }).click();
  await expect(special).not.toContainText("(cerrada)");

  await remove.click();
  await expect(remove).toBeHidden();
  await page.goto("/");
  await expect(page.getByText(`${shown}: 10:05 a 12:55`)).toHaveCount(0);
});
