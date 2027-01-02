import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";

test("an admin adds, edits, and deactivates a service", async ({ page, isMobile }) => {
  const name = `Teñido ${randomUUID().slice(0, 8)}`;
  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Servicios");

  const add = page.getByRole("form", { name: "Agregar servicio" });
  await add.getByLabel("Nombre").fill(name);
  await add.getByLabel("Precio").fill("20.5");
  await add.getByLabel("Puntos").fill("150");
  await add.getByRole("button", { name: "Agregar servicio" }).click();
  await expect(add.getByText("Escribe el precio en pesos")).toBeVisible();
  await expect(add.getByLabel("Nombre")).toHaveValue(name);
  if (!isMobile) {
    // The error does not move the field out of line with the one next to it.
    const nameBox = await add.getByLabel("Nombre").boundingBox();
    const priceBox = await add.getByLabel("Precio").boundingBox();
    expect(nameBox!.y).toBeCloseTo(priceBox!.y, 0);
  }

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

test("visitors see the prices on the home page, and the changes of an admin", async ({
  page,
  browser,
}) => {
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Weekend map" }),
  );
  await page.goto("/");
  const services = page.getByRole("region", { name: "Servicios y precios" });
  const haircut = services.getByRole("listitem").filter({ hasText: "Corte y barba" });
  await expect(haircut).toContainText("$17.000");
  await expect(haircut).toContainText("Suma 100 puntos");
  // The longest of the services fits in its card, also on the smallest phones.
  const size = page.viewportSize()!;
  for (const width of [320, 1000, 1152]) {
    await page.setViewportSize({ width, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const price = (await haircut.getByText("$17.000").boundingBox())!;
    const card = (await services.boundingBox())!;
    expect(price.x + price.width, `${width}`).toBeLessThan(card.x + card.width);
  }
  await page.setViewportSize(size);

  const name = `Color ${randomUUID().slice(0, 8)}`;
  const { error } = await serviceClient()
    .from("services")
    .insert({ name, price_cents: 2000000, points: 0 });
  if (error) throw error;
  await page.reload();
  const added = services.getByRole("listitem").filter({ hasText: name });
  await expect(added).toContainText("$20.000");
  await expect(added).not.toContainText("punto");

  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.goto("/admin/services");
  const edit = admin.getByRole("form", { name: `Editar ${name}` });
  await edit.getByLabel("Precio").fill("21.500");
  await edit.getByLabel("Puntos").fill("1");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(edit.getByRole("status")).toBeVisible();
  await page.reload();
  await expect(added).toContainText("$21.500");
  await expect(added).toContainText("Suma 1 punto");
  await expect(added).not.toContainText("puntos");

  await admin.getByRole("button", { name: `Desactivar ${name}` }).click();
  await expect(admin.getByRole("button", { name: `Activar ${name}`, exact: true })).toBeVisible();
  await context.close();
  await page.reload();
  await expect(haircut).toBeVisible();
  await expect(added).toBeHidden();
});
