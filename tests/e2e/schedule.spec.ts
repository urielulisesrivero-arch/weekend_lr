import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin } from "./accounts";

test("an admin changes a day and closes a date, and the home page shows it", async ({
  page,
}, testInfo) => {
  // The projects run at the same time on one database, so each one uses its own day.
  const isPhone = testInfo.project.name === "phone";
  const day = isPhone ? "Domingo" : "Lunes";
  const [date, shown] = isPhone ? ["2035-05-01", "01/05/2035"] : ["2035-12-25", "25/12/2035"];

  await loginAsAdmin(page, await createAccount("admin"));
  await page.getByRole("link", { name: "Días y horarios" }).click();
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
