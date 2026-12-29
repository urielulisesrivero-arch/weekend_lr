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

test("a visitor can open the Instagram of the shop", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "@weekend_lr" })).toHaveAttribute(
    "href",
    "https://www.instagram.com/weekend_lr/",
  );
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`a visitor can rate the shop in Google, with motion: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.route("https://www.google.com/**", (route) => route.fulfill({ body: "" }));
    await page.goto("/");
    const link = page.getByRole("link", { name: "Califícanos en Google" });
    await expect(link).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/place\//);
    // Google does not allow to ask for a number of stars.
    await expect(link).toHaveAccessibleName("¿Ya viniste? Califícanos en Google");

    const stars = link.locator(".stars");
    const animations = () =>
      stars.evaluate((element) => element.getAnimations({ subtree: true }).length);
    await expect(stars).toHaveAttribute("data-state", "waiting");
    expect(await animations()).toBe(0);
    await link.scrollIntoViewIfNeeded();
    await expect(stars).toHaveAttribute("data-state", "lighting");
    if (reducedMotion === "reduce") expect(await animations()).toBe(0);
    // They end lit, and stay that way.
    await expect.poll(animations).toBe(0);
    await expect(stars.locator("svg").last()).not.toHaveCSS("fill", "rgba(0, 0, 0, 0)");
    await page.evaluate(() => scrollTo(0, 0));
    await expect(link).not.toBeInViewport();
    await expect(stars).toHaveAttribute("data-state", "lighting");
  });
}
