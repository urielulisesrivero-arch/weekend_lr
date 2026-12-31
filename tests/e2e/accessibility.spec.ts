import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin } from "./accounts";

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const path of ["/", "/login", "/register", "/privacy", "/unsubscribe", "/missing"]) {
      test(`${path} has no detectable accessibility problems`, async ({ page }) => {
        // The map belongs to Google, so the tests check only the page around it.
        await page.route("https://www.google.com/**", (route) =>
          route.fulfill({
            contentType: "text/html",
            body: '<html lang="es"><title>Mapa</title></html>',
          }),
        );
        await page.goto(path);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    }

    test("signed-in pages have no detectable accessibility problems", async ({ page }) => {
      // It goes through many pages.
      test.slow();
      await loginAsAdmin(page, await createAccount("admin"));
      for (const path of [
        "/profile",
        "/bookings",
        "/bookings/new",
        "/points",
        "/admin/bookings",
        "/admin/users",
        "/admin/services",
        "/admin/schedule",
        "/admin/settings",
        "/admin/points",
        "/admin/missions",
        "/admin/codes",
        "/admin/news",
        "/admin/photos",
        "/admin/barbers",
        "/admin/barbers/new",
        "/admin/statistics",
        "/admin/changes",
      ]) {
        await page.goto(path);
        expect((await new AxeBuilder({ page }).analyze()).violations, path).toEqual([]);
      }
    });
  });
}
