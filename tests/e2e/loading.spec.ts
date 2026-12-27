import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer } from "./accounts";
import { openAdminSection } from "./admin-section";

const notice = (page: Page) => page.locator("[aria-live]").getByText("Cargando…");

/** Keeps the answer for a page until the test lets it go, like a slow connection. */
async function hold(page: Page, path: string) {
  let open = () => {};
  const opened = new Promise<void>((resolve) => (open = resolve));
  await page.route(
    (url) => url.pathname === path && url.searchParams.has("_rsc"),
    async (route) => {
      await opened;
      await route.continue();
    },
  );
  return open;
}

test("a slow page says that it is loading", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  const open = await hold(page, "/points");
  await page.getByRole("link", { name: "Mis puntos" }).click();
  await expect(notice(page)).toBeInViewport({ ratio: 1 });
  // The page from before stays, and its links keep their names.
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mis puntos", exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const animation = () =>
    notice(page).evaluate((element) => getComputedStyle(element, "::before").animationName);
  expect(await animation()).toBe("turn");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await animation()).toBe("none");

  open();
  await expect(page.getByRole("heading", { name: "Mis puntos", level: 1 })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test("the panel also says it", async ({ page }) => {
  await loginAsAdmin(page, await createAccount("admin"));
  const open = await hold(page, "/admin/services");
  await openAdminSection(page, "Servicios");
  await expect(notice(page)).toBeInViewport({ ratio: 1 });
  open();
  await expect(page.getByRole("heading", { name: "Servicios y precios" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test("a page that opens quickly does not flash", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.evaluate(() => {
    const place = document.getElementById("loading")!;
    new MutationObserver(() => (document.body.dataset.flashed = "yes")).observe(place, {
      childList: true,
    });
  });
  // The clock of the page stops, so a busy computer does not count as a slow connection.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole("link", { name: "Mis puntos" }).click();
  await expect(page.getByRole("heading", { name: "Mis puntos", level: 1 })).toBeVisible();
  await page.clock.runFor(5000);
  await expect(page.locator("body")).not.toHaveAttribute("data-flashed");
});
