import { expect, test } from "@playwright/test";

test("a visitor sees where the shop is", async ({ page }) => {
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Weekend map" }),
  );
  await page.goto("/");
  const location = page.getByRole("region", { name: "Dónde estamos" });
  await expect(location).toContainText("Oncativo 2417, esquina Paso de la Patria");
  await location.scrollIntoViewIfNeeded();
  await expect(page.frameLocator('iframe[title="Mapa del local"]').locator("body")).toContainText(
    "Weekend map",
  );
  await expect(location.getByRole("link", { name: "Abrir en Google Maps" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.google\.com\/maps\?cid=\d+$/,
  );
  // The map must not make the page wider than a phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
