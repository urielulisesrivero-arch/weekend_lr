import { expect, test } from "@playwright/test";
import { createAccount, loginAsCustomer } from "./accounts";

test("a visitor goes to book from the menu, and it marks the open page", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Weekend" });
  await expect(menu.getByRole("link")).toHaveText(["Inicio", "Reservar", "Iniciar sesión"]);
  await expect(menu.getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
  await menu.getByRole("link", { name: "Reservar" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("a customer has the same menu in the home page and in the account", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  const menu = page.getByRole("navigation", { name: "Mi cuenta" });
  const names = ["Inicio", "Reservar", "Mis turnos", "Mis puntos", "Mi perfil"];
  await expect(menu.getByRole("link")).toHaveText(names);
  await menu.getByRole("link", { name: "Inicio" }).click();
  await expect(page).toHaveURL("/");
  await expect(menu.getByRole("link")).toHaveText(names);
  await menu.getByRole("link", { name: "Mis puntos" }).click();
  await expect(page.getByRole("heading", { name: "Mis puntos" })).toBeVisible();
  const open = menu.locator("[aria-current]");
  await expect(open).toHaveText("Mis puntos");

  // At the top of a computer, and at the bottom of a phone. It fits in both.
  for (const { width, height, bottom } of [
    { width: 1280, height: 720, bottom: false },
    { width: 1120, height: 720, bottom: false },
    { width: 320, height: 640, bottom: true },
    { width: 360, height: 640, bottom: true },
  ]) {
    await page.setViewportSize({ width, height });
    const box = (await menu.boundingBox())!;
    if (bottom) {
      expect(box.y + box.height).toBe(height);
      // No name takes two lines.
      expect(box.height).toBeLessThan(75);
    } else expect(box.y).toBeLessThan(20);
    for (const link of await menu.getByRole("link").all())
      await expect(link).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  // It does not cover the logo nor the button of the theme.
  await page.setViewportSize({ width: 1120, height: 720 });
  const box = (await menu.boundingBox())!;
  const logo = (await page.locator(".site-header a").boundingBox())!;
  const theme = (await page.getByRole("button", { name: "Cambiar entre modo" }).boundingBox())!;
  expect(logo.x + logo.width).toBeLessThanOrEqual(box.x);
  expect(box.x + box.width).toBeLessThanOrEqual(theme.x);
});
