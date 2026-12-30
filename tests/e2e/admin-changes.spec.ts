import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer } from "./accounts";
import { openAdminSection } from "./admin-section";

test("an admin reads who changed what, and a customer cannot", async ({ page }) => {
  const [author, reader, customer] = [
    await createAccount("admin"),
    await createAccount("admin"),
    await createAccount(),
  ];
  const service = `Teñido ${randomUUID().slice(0, 8)}`;
  await loginAsAdmin(page, author);
  await openAdminSection(page, "Servicios");
  const add = page.getByRole("form", { name: "Agregar servicio" });
  await add.getByLabel("Nombre").fill(service);
  await add.getByLabel("Precio").fill("20.000");
  await add.getByLabel("Puntos").fill("150");
  await add.getByRole("button", { name: "Agregar servicio" }).click();
  const edit = page.getByRole("form", { name: `Editar ${service}` });
  await edit.getByLabel("Precio").fill("22.000");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(edit.getByRole("status")).toBeVisible();
  // The other tests should not see it.
  await page.getByRole("button", { name: `Desactivar ${service}` }).click();
  await expect(page.getByRole("button", { name: `Activar ${service}` })).toBeVisible();
  await page.goto(`/admin/users?search=${customer.email}`);
  await page.getByRole("button", { name: "Dar de baja" }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByRole("button", { name: "Reactivar" })).toBeVisible();

  await page.context().clearCookies();
  await loginAsAdmin(page, reader);
  await openAdminSection(page, "Cambios");
  await expect(page.getByRole("heading", { name: "Cambios de los admins" })).toBeVisible();
  const changes = page.getByRole("listitem").filter({ hasText: `, ${author.fullName}. ` });
  await expect(changes).toHaveText([
    new RegExp(`Dio de baja la cuenta de ${customer.fullName}$`),
    new RegExp(`Desactivó el servicio ${service}$`),
    new RegExp(`Cambió el servicio ${service}\\. Precio: antes \\$20\\.000, ahora \\$22\\.000$`),
    new RegExp(`Agregó el servicio ${service}$`),
  ]);
  await page.goto("/admin/changes?page=9999");
  await expect(page.getByText("No hay cambios en esta página.")).toBeVisible();

  await page.context().clearCookies();
  await loginAsCustomer(page, await createAccount());
  await page.goto("/admin/changes");
  await expect(page.getByRole("heading", { name: "Cambios de los admins" })).toHaveCount(0);
  await expect(page.getByText(author.fullName)).toHaveCount(0);
});
