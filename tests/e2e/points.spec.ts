import { expect, test, type Locator } from "@playwright/test";
import { createAccount, givePoints, loginAsAdmin, loginAsCustomer, redeemPoints } from "./accounts";
import { chooseDay } from "./calendar";
import { openAdminSection } from "./admin-section";

test("a customer redeems points and books with the discount", async ({ page }) => {
  const person = await createAccount();
  await givePoints(person, 500);
  await loginAsCustomer(page, person);
  await page.getByRole("link", { name: "Mis puntos" }).click();
  await expect(page.getByText("Tienes 500 puntos")).toBeVisible();
  await expect(page.getByText("Te faltan 100", { exact: true })).toBeVisible();

  // One tap spends nothing.
  await page.getByRole("button", { name: "Canjear 20% de descuento" }).click();
  const dialog = page.getByRole("dialog", { name: "Canjear 20% de descuento" });
  await expect(dialog).toContainText("Usas 400 puntos y te quedan 100.");
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByText("Tienes 500 puntos")).toBeVisible();

  await redeemPoints(page, 20);
  await expect(page.getByText("Tienes 100 puntos")).toBeVisible();
  const message = await page.getByRole("status").filter({ hasText: "Tu código es" }).innerText();
  const code = /[A-Z0-9]{5}(?=\.)/.exec(message)![0];
  const item = page.getByRole("listitem").filter({ hasText: code });
  await expect(item).toContainText("Listo para usar");
  await expect(page.getByRole("listitem").filter({ hasText: "-400 puntos" })).toBeVisible();

  await page.getByRole("link", { name: "Reservar" }).click();
  await page.getByRole("radio", { name: "Corte $15.000", exact: true }).check();
  await expect(page.getByText("Total a transferir $15.000")).toBeVisible();
  await page.getByLabel("Descuento").selectOption({ label: `20% con el código ${code}` });
  await expect(page.getByText("Total a transferir $12.000")).toBeVisible();
  await chooseDay(page, 0);
  await page.getByLabel("Comprobante").setInputFiles({
    name: "comprobante.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 test"),
  });
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Pendiente" })).toContainText(
    "$12.000",
  );

  await page.goto("/points");
  await expect(item).toContainText("Usado");
  await page.goto("/bookings/new");
  await expect(page.getByLabel("Descuento")).toBeHidden();
});

test("an admin changes a reward", async ({ page }, testInfo) => {
  // The projects run at the same time on one database, and the rewards are shared.
  test.skip(testInfo.project.name === "phone", "Runs once, on desktop");

  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Beneficios");
  const form = page.getByRole("form", { name: "Beneficio 4" });
  await expect(form.getByLabel("Puntos")).toHaveValue("1000");
  await form.getByLabel("Puntos").fill("1200");
  await form.getByLabel("Descuento").fill("100");
  await form.getByRole("button").click();
  await expect(form.getByText("Escribe un porcentaje entero, de 1 a 99.")).toBeVisible();

  await form.getByLabel("Descuento").fill("85");
  await form.getByRole("button").click();
  await expect(form.getByRole("status")).toBeVisible();
  await page.goto("/points");
  await expect(
    page.getByRole("listitem").filter({ hasText: "85% de descuento 1200 puntos" }),
  ).toBeVisible();

  await page.goto("/admin/points");
  await form.getByLabel("Puntos").fill("1000");
  await form.getByLabel("Descuento").fill("80");
  await form.getByRole("button").click();
  await expect(form.getByRole("status")).toBeVisible();
});

test.describe("on a small screen", () => {
  test.use({
    viewport: { width: 360, height: 640 },
    permissions: ["clipboard-read", "clipboard-write"],
  });

  test("a double tap spends nothing", async ({ page }) => {
    const person = await createAccount();
    await givePoints(person, 500);
    await loginAsCustomer(page, person);
    await page.goto("/points");
    const open = page.getByRole("button", { name: "Canjear 20% de descuento" });
    const dialog = page.getByRole("dialog", { name: "Canjear 20% de descuento" });
    const back = dialog.getByRole("button", { name: "Volver" });
    const center = async (button: Locator) => {
      const { x, y, width, height } = (await button.boundingBox())!;
      return [x + width / 2, y + height / 2] as const;
    };

    await open.click();
    await expect(back).toBeFocused();
    const places = [await center(back), await center(dialog.getByText("Sí, continuar"))];
    await back.click();
    for (const place of places) {
      // The first tap on the page, and the second one on the dialog that has just opened.
      await open.click();
      await page.mouse.click(...place);
      await page.reload();
      await expect(page.getByText("Tienes 500 puntos")).toBeVisible();
    }
  });

  test("the code is seen without scrolling, and can be copied", async ({ page }) => {
    const person = await createAccount();
    await givePoints(person, 1400);
    await loginAsCustomer(page, person);
    await page.goto("/points");
    // The first and the last of the list.
    for (const percent of [20, 80]) {
      await redeemPoints(page, percent);
      const message = page.getByRole("status").filter({ hasText: "Tu código es" });
      const points = percent === 20 ? 400 : 1000;
      await expect(message).toContainText(`Canjeaste ${points} puntos.`);
      await expect(message).toBeInViewport({ ratio: 1 });
    }

    const copy = page.getByRole("button", { name: /^Copiar/ }).first();
    const code = /^Copiar (\S+)/.exec(await copy.innerText())![1];
    await copy.click();
    await expect(page.getByText("Copiado.")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  });
});
