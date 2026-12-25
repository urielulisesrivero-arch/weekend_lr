import { expect, test, type Page } from "@playwright/test";

const BLACK = "rgb(20, 20, 20)";
const WHITE = "rgb(243, 241, 236)";

const logo = (page: Page) => page.getByRole("heading", { level: 1 }).getByRole("img");

for (const { device, first, second } of [
  { device: "light", first: BLACK, second: WHITE },
  { device: "dark", first: WHITE, second: BLACK },
] as const) {
  test.describe(`on a device in ${device} mode`, () => {
    test.use({ colorScheme: device });

    test("the site starts in that mode, and remembers another one", async ({ page }) => {
      await page.goto("/");
      await expect(logo(page)).toHaveCSS("fill", first);
      await page.getByRole("button", { name: "Cambiar entre modo claro y oscuro" }).click();
      await expect(logo(page)).toHaveCSS("fill", second);

      await page.reload();
      await expect(logo(page)).toHaveCSS("fill", second);
      await page.getByRole("link", { name: "Iniciar sesión" }).click();
      await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toHaveCSS(
        "color",
        second,
      );

      await page.getByRole("button", { name: "Cambiar entre modo claro y oscuro" }).click();
      await page.goto("/");
      await expect(logo(page)).toHaveCSS("fill", first);
    });
  });
}
