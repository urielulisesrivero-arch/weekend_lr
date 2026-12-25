import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin } from "./accounts";

for (const path of ["/", "/login", "/register", "/unsubscribe"]) {
  test(`${path} has no detectable accessibility problems`, async ({ page }) => {
    await page.goto(path);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

test("signed-in pages have no detectable accessibility problems", async ({ page }) => {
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
  ]) {
    await page.goto(path);
    expect((await new AxeBuilder({ page }).analyze()).violations, path).toEqual([]);
  }
});
