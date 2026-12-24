import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin } from "./accounts";

test("an admin adds, edits, and deactivates a service", async ({ page }) => {
  const name = `Teñido ${randomUUID().slice(0, 8)}`;
  await loginAsAdmin(page, await createAccount("admin"));
  await page.getByRole("link", { name: "Servicios" }).click();

  const add = page.getByRole("form", { name: "Agregar servicio" });
  await add.getByLabel("Nombre").fill(name);
  await add.getByLabel("Precio").fill("20.5");
  await add.getByLabel("Puntos").fill("150");
  await add.getByRole("button", { name: "Agregar servicio" }).click();
  await expect(add.getByText("Escribe el precio en pesos")).toBeVisible();
  await expect(add.getByLabel("Nombre")).toHaveValue(name);

  await add.getByLabel("Precio").fill("20.000");
  await add.getByRole("button", { name: "Agregar servicio" }).click();
  await expect(add.getByRole("status")).toContainText(name);
  await expect(add.getByLabel("Nombre")).toHaveValue("");

  const edit = page.getByRole("form", { name: `Editar ${name}` });
  await expect(edit.getByLabel("Precio")).toHaveValue("20.000");
  await edit.getByLabel("Precio").fill("22000");
  await edit.getByLabel("Puntos").fill("200");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(edit.getByRole("status")).toBeVisible();
  await page.getByRole("button", { name: `Desactivar ${name}` }).click();
  await expect(page.getByRole("button", { name: `Activar ${name}`, exact: true })).toBeVisible();

  await page.reload();
  await expect(edit.getByLabel("Precio")).toHaveValue("22.000");
  await expect(edit.getByLabel("Puntos")).toHaveValue("200");
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("No disponible");
});
