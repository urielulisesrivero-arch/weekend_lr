import { expect, test, type Page } from "@playwright/test";

const title = (page: Page) => page.getByRole("heading", { name: "Encontrá tu próximo look" });
/** How many pieces of the home page moved since it opened. */
const risen = (page: Page) => page.evaluate(() => (window as unknown as { risen: number }).risen);
const press = (page: Page) =>
  page.getByRole("button", { name: "Cambiar entre modo claro y oscuro" }).click();

test.beforeEach(async ({ page }) => {
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Weekend map" }),
  );
  await page.addInitScript(() => {
    const counts = Object.assign(window, { risen: 0, reveals: 0 });
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...options) {
      counts.risen++;
      return animate.apply(this, options);
    };
    const { startViewTransition } = Document.prototype;
    Document.prototype.startViewTransition = function (...options) {
      counts.reveals++;
      return startViewTransition.apply(this, options);
    };
  });
});

const reveals = (page: Page) =>
  page.evaluate(() => (window as unknown as { reveals: number }).reveals);

test("the sections of the home page rise once, as they enter the screen", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(await risen(page)).toBe(0);
  // The top of the haircuts can be on the screen from the start.
  await page.getByRole("heading", { name: "Horarios" }).scrollIntoViewIfNeeded();
  await expect.poll(() => risen(page)).toBeGreaterThan(0);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect
    .poll(() =>
      page.evaluate(() => document.querySelector("main")!.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
  const all = await risen(page);
  await page.evaluate(() => scrollTo(0, 0));
  await title(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  expect(await risen(page)).toBe(all);
  await expect(title(page)).toHaveCSS("opacity", "1");
});

test("the other mode opens from the button, also with two quick clicks", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const mode = () => page.evaluate(() => document.documentElement.dataset.theme);
  await press(page);
  await expect.poll(mode).toBe("dark");
  expect(await reveals(page)).toBe(1);
  await page.getByRole("button", { name: "Cambiar entre modo" }).evaluate((button) => {
    (button as HTMLElement).click();
    (button as HTMLElement).click();
  });
  await expect.poll(() => reveals(page)).toBe(3);
  // The server saves one after another, and answers with each of them.
  await page.waitForLoadState("networkidle");
  await expect.poll(mode).toBe("dark");
  await page.reload();
  expect(await mode()).toBe("dark");
  expect(errors).toEqual([]);
});

test.describe("with less movement", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("nothing rises, and the mode changes at once", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);
    expect(await risen(page)).toBe(0);
    await press(page);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.theme))
      .toBe("dark");
    expect(await reveals(page)).toBe(0);
  });
});
