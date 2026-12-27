import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer } from "./accounts";
import { openAdminSection } from "./admin-section";

test("an admin changes the payment and contact details, and customers see them", async ({
  page,
  browser,
}, testInfo) => {
  // The projects run at the same time on one database, and there is only one row of settings.
  test.skip(testInfo.project.name === "phone", "Runs once, on desktop");

  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Pagos y contacto");
  const form = page.getByRole("form", { name: "Datos de pago y contacto" });
  await form.getByLabel("Alias").fill("alias.de.prueba");
  await form.getByLabel("CVU").fill("0000003100012345678906");
  await form.getByLabel("Titular").fill("Ana Prueba");
  await form.getByLabel("Link de Mercado Pago").fill("link.mercadopago.com.ar/prueba");
  await form.getByLabel("WhatsApp").fill("11 2345-6789");
  await form.getByRole("button").click();
  await expect(form.getByText("Ese CVU no es válido")).toBeVisible();
  await expect(form.getByLabel("Alias")).toHaveValue("alias.de.prueba");

  await form.getByLabel("CVU").fill("0000003100012345678907");
  await form.getByRole("button").click();
  await expect(form.getByRole("status")).toBeVisible();
  await expect(form.getByLabel("WhatsApp")).toHaveValue("+54 9 11 2345 6789");

  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  const visitor = await context.newPage();
  const whatsapp = visitor.getByRole("link", { name: "Escríbenos por WhatsApp" });
  await visitor.goto("/");
  await expect(whatsapp).toHaveAttribute("href", "https://wa.me/5491123456789");
  // In view without scrolling, and still there at the end of the page.
  await expect(whatsapp).toBeInViewport({ ratio: 1 });
  await visitor.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(whatsapp).toBeInViewport({ ratio: 1 });
  // Admins have no one to write to in the panel.
  await expect(page.getByRole("link", { name: "Escríbenos por WhatsApp" })).toHaveCount(0);

  await loginAsCustomer(visitor, await createAccount());
  await visitor.goto("/bookings/new");
  await expect(whatsapp).toBeVisible();
  // On a phone, it stays above the menu at the bottom.
  const size = visitor.viewportSize()!;
  await visitor.setViewportSize({ width: 360, height: 640 });
  const menu = await visitor.getByRole("navigation", { name: "Mi cuenta" }).boundingBox();
  const button = await whatsapp.boundingBox();
  expect(menu!.y).toBeGreaterThan(320);
  expect(button!.y + button!.height).toBeLessThan(menu!.y);
  await visitor.setViewportSize(size);
  await expect(visitor.getByText("Alias: alias.de.prueba")).toBeVisible();
  await visitor.getByRole("button", { name: "Copiar alias" }).click();
  await expect(visitor.getByText("Copiado.")).toBeVisible();
  expect(await visitor.evaluate(() => navigator.clipboard.readText())).toBe("alias.de.prueba");
  const copyCvu = visitor.getByRole("button", { name: "Copiar CVU" });
  await copyCvu.click();
  await expect(visitor.getByText("Copiado.")).toHaveCount(2);
  expect(await visitor.evaluate(() => navigator.clipboard.readText())).toBe(
    "0000003100012345678907",
  );
  await expect(visitor.getByText("Este link solo funciona con Mercado Pago.")).toBeVisible();
  await expect(visitor.getByText("CVU: 0000003100012345678907")).toBeVisible();
  await expect(visitor.getByText("Titular: Ana Prueba")).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Pagar con Mercado Pago" })).toHaveAttribute(
    "href",
    "https://link.mercadopago.com.ar/prueba",
  );

  await form.getByLabel("Alias").fill("alias.nuevo");
  await form.getByRole("button").click();
  await expect(form.getByLabel("Alias")).toHaveValue("alias.nuevo");
  await expect(form.getByRole("status")).toBeVisible();
  await expect(async () => {
    await visitor.reload();
    await expect(visitor.getByText("Alias: alias.nuevo")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await context.close();
});
