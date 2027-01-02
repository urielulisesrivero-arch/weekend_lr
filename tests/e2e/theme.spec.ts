import { expect, test, type Page } from "@playwright/test";

const BLACK = "rgb(20, 20, 20)";
const WHITE = "rgb(243, 241, 236)";

const HEADERS = { [BLACK]: "#ffffff", [WHITE]: "#161615" };

/** Presses the button, and waits until the server saves the choice. */
async function changeTheme(page: Page, ink: typeof BLACK | typeof WHITE) {
  await page.getByRole("button", { name: "Cambiar entre modo claro y oscuro" }).click();
  // The bar of the browser takes the color of the header.
  const bar = page.locator('meta[name="theme-color"]');
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveAttribute("content", HEADERS[ink]);
}

/** Not the logo, because the top of the home page is dark in both modes. */
const title = (page: Page) => page.getByRole("heading", { name: "Servicios y precios" });

/** The button shows the moon in the light mode, and the sun in the dark one. */
async function expectMode(page: Page, ink: typeof BLACK | typeof WHITE) {
  await expect(title(page)).toHaveCSS("color", ink);
  const icons = page.getByRole("button", { name: "Cambiar entre modo" }).locator("svg");
  await expect(icons).toHaveCount(2);
  const hidden = "rgba(0, 0, 0, 0)";
  await expect(icons.first()).toHaveCSS("stroke", ink === BLACK ? BLACK : hidden);
  await expect(icons.last()).toHaveCSS("stroke", ink === BLACK ? hidden : WHITE);
}

for (const { device, first, second } of [
  { device: "light", first: BLACK, second: WHITE },
  { device: "dark", first: WHITE, second: BLACK },
] as const) {
  test.describe(`on a device in ${device} mode`, () => {
    test.use({ colorScheme: device });

    test("the site starts in that mode, and remembers another one", async ({ page }) => {
      await page.goto("/");
      await expectMode(page, first);
      await changeTheme(page, second);
      await expectMode(page, second);
      // Safari may forget in a week the cookies that the browser writes, but not those of the server.
      const cookie = (await page.context().cookies()).find(({ name }) => name === "theme");
      expect(cookie).toMatchObject({ httpOnly: true });

      await page.reload();
      await expectMode(page, second);
      await page.locator(".hero").getByRole("link", { name: "Iniciar sesión" }).click();
      await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toHaveCSS(
        "color",
        second,
      );

      await changeTheme(page, first);
      await page.goto("/");
      await expectMode(page, first);
    });
  });
}
