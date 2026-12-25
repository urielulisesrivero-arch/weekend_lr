import { expect, test } from "@playwright/test";

test("a wrong address explains it and leads to the home page", async ({ page }) => {
  const response = await page.goto("/missing");
  expect(response!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(page).toHaveURL(/\/$/);
});
