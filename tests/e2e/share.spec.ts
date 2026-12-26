import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin } from "./accounts";

const DESCRIPTION = "Reserva tu turno en la barbería y suma puntos.";

const meta = (page: Page, name: string) =>
  page.locator(`head meta[property="${name}"], head meta[name="${name}"]`);

test.describe("in WhatsApp", () => {
  test.use({ userAgent: "WhatsApp/2.23.20.0", javaScriptEnabled: false });

  test("a shared link shows the name, a description, and a photo of the shop", async ({
    page,
    request,
    baseURL,
  }) => {
    // A private page sends people without a session to sign in, which has the same photo.
    for (const [path, title] of [
      ["/", "Weekend Clothing and Barber"],
      ["/bookings/new", "Iniciar sesión - Weekend"],
    ] as const) {
      await page.goto(path);
      await expect(meta(page, "og:title")).toHaveAttribute("content", title);
      await expect(meta(page, "og:description")).toHaveAttribute("content", DESCRIPTION);
      await expect(meta(page, "og:site_name")).toHaveAttribute(
        "content",
        "Weekend Clothing and Barber",
      );
      const image = (await meta(page, "og:image").getAttribute("content")) ?? "";
      expect(image.startsWith(`${baseURL}/`), image).toBe(true);
      const photo = await request.get(image, { maxRedirects: 0 });
      expect(photo.status()).toBe(200);
      expect(photo.headers()["content-type"]).toBe("image/jpeg");
      // WhatsApp may leave out bigger photos.
      expect((await photo.body()).length).toBeLessThan(300_000);
    }
  });
});

test("search engines only show the home page", async ({ page }) => {
  // It goes through many pages.
  test.slow();
  await page.goto("/");
  await expect(meta(page, "robots")).toHaveAttribute("content", "index");
  const expectHidden = async (paths: string[]) => {
    for (const path of paths) {
      await page.goto(path);
      await expect(meta(page, "robots").first(), path).toHaveAttribute("content", "noindex");
    }
  };
  await expectHidden(["/login", "/register", "/recover", "/unsubscribe", "/missing"]);
  await loginAsAdmin(page, await createAccount("admin"));
  await expectHidden(["/profile", "/bookings", "/points", "/admin/bookings", "/admin/users"]);
});
