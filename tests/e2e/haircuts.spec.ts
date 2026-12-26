import { expect, test, type Locator } from "@playwright/test";

const NAMES = ["Low Mullet", "Burst Fade", "Mohicano", "Taper"];

test.beforeEach(async ({ page }) => {
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Weekend map" }),
  );
});

/** The picture that the viewer shows now. */
const picture = (viewer: Locator) =>
  viewer.evaluate((element) => element.shadowRoot!.querySelector("canvas")!.toDataURL());

/** Waits until the 48 images of the haircut are loaded, and returns the one on the screen. */
async function loaded(viewer: Locator, cut: string) {
  await viewer.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      viewer.evaluate(
        (_, name) =>
          performance.getEntriesByType("resource").filter(({ name: url }) => url.includes(name))
            .length,
        `/${cut}/`,
      ),
    )
    .toBe(48);
  await viewer.page().waitForLoadState("networkidle");
  return picture(viewer);
}

test("the home page shows the four haircuts, and the arrow keys turn them", async ({ page }) => {
  const failed: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/cortes-360/") && !response.ok()) failed.push(response.url());
  });
  await page.goto("/");
  await expect(page.locator("figure")).toHaveText(NAMES);
  for (const name of NAMES) {
    const viewer = page.getByRole("img", { name: `${name}, vista 360°` });
    const start = await loaded(viewer, name.toLowerCase().replace(" ", "-"));
    await viewer.press("ArrowRight");
    await expect.poll(() => picture(viewer), name).not.toBe(start);
    await viewer.press("ArrowLeft");
    await expect.poll(() => picture(viewer), name).toBe(start);
  }
  expect(failed).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a haircut turns with the mouse, and goes back when it leaves", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones have no mouse");
  await page.goto("/");
  const viewer = page.getByRole("img", { name: "Taper, vista 360°" });
  const start = await loaded(viewer, "taper");
  await viewer.hover({ position: { x: 20, y: 50 } });
  await expect.poll(() => picture(viewer)).not.toBe(start);
  await page.mouse.move(0, 0);
  await expect.poll(() => picture(viewer)).toBe(start);
});

test("a finger turns a haircut sideways, and scrolls the page up", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Only touch screens");
  await page.goto("/");
  const viewer = page.getByRole("img", { name: "Taper, vista 360°" });
  const start = await loaded(viewer, "taper");
  const box = (await viewer.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const client = await page.context().newCDPSession(page);
  const swipe = async (toX: number, toY: number) => {
    const steps = 15;
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let step = 1; step <= steps; step++) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + (toX * step) / steps, y: y + (toY * step) / steps }],
      });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };

  const scroll = await page.evaluate(() => scrollY);
  await swipe(60, 0);
  await expect.poll(() => picture(viewer)).not.toBe(start);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);

  await swipe(0, -180);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scroll + 50);
});

test("the images need no session, and browsers keep them", async ({ page, request }) => {
  const viewer = page.locator("haircut-360").first();
  await page.goto("/");
  const backdrop = await viewer.getAttribute("backdrop");
  for (const path of [backdrop!, "/cortes-360/img/taper/sm/side/00.webp"]) {
    // A wrong session would be cleared here if the proxy checked it.
    const response = await request.get(path, {
      headers: { cookie: "sb-127-auth-token=wrong" },
    });
    expect(response.status(), path).toBe(200);
    expect(response.headers()["set-cookie"], path).toBeUndefined();
    expect(response.headers()["cache-control"], path).toContain("immutable");
  }
});
