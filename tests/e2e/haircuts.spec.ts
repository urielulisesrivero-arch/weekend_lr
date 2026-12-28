import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const NAMES = ["Low Mullet", "Burst Fade", "Mohicano", "Taper"];

test.beforeEach(async ({ page }) => {
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Weekend map" }),
  );
});

const choice = (page: Page, name: string) => page.getByRole("radio", { name });
const chosen = (page: Page, name: string) =>
  page.getByRole("img", { name: `${name}. Gíralo con las flechas.` });

/** How many images to turn a haircut the page asked for. */
const downloads = (page: Page, cut: string) =>
  page.evaluate((path) => {
    const urls = performance
      .getEntriesByType("resource")
      .map(({ name }) => name)
      // The still picture of the list is not one of them.
      .filter((name) => name.includes(path) && !name.includes("/sm/side/12."));
    // The route of beforeEach turns the cache off, so a haircut can be downloaded again.
    return new Set(urls).size;
  }, `/${cut}/`);

/** Where the viewer is in the page, which does not change when the page scrolls. */
const place = (viewer: Locator) =>
  viewer.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + scrollX, y: Math.round(y + scrollY), width, height };
  });

/** The picture that the viewer shows now. */
const picture = (viewer: Locator) =>
  viewer.evaluate((element) => element.shadowRoot!.querySelector("canvas")!.toDataURL());

/** Waits until the 48 images of the haircut are loaded, and returns the one on the screen. */
async function loaded(viewer: Locator, cut: string) {
  await viewer.scrollIntoViewIfNeeded();
  await expect.poll(() => downloads(viewer.page(), cut)).toBe(48);
  await viewer.page().waitForLoadState("networkidle");
  return picture(viewer);
}

test("a person chooses a haircut, sees it big, and turns it with the keys", async ({ page }) => {
  const failed: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/cortes-360/") && !response.ok()) failed.push(response.url());
  });
  await page.goto("/");
  await expect(page.getByRole("radio")).toHaveCount(4);
  await expect(choice(page, "Low Mullet")).toBeChecked();
  await loaded(chosen(page, "Low Mullet"), "low-mullet");
  for (const cut of ["burst-fade", "mohicano", "taper"]) expect(await downloads(page, cut)).toBe(0);
  expect((await new AxeBuilder({ page }).include(".haircuts").analyze()).violations).toEqual([]);

  // The arrow keys change the choice in the list, and turn the haircut that is big.
  await choice(page, "Low Mullet").focus();
  for (const name of [...NAMES.slice(1), NAMES[0]!]) {
    const before = await picture(page.locator("haircut-360"));
    await page.keyboard.press("ArrowRight");
    await expect(choice(page, name)).toBeChecked();
    const viewer = chosen(page, name);
    await expect.poll(() => picture(viewer), name).not.toBe(before);
    const start = await loaded(viewer, name.toLowerCase().replace(" ", "-"));
    await viewer.press("ArrowRight");
    await expect.poll(() => picture(viewer), name).not.toBe(start);
    await viewer.press("ArrowLeft");
    await expect.poll(() => picture(viewer), name).toBe(start);
    await choice(page, name).focus();
  }
  expect(failed).toEqual([]);
  await expect(page.getByText("360")).toHaveCount(0);
});

test("the chosen haircut is big, and the page does not move when it changes", async ({
  page,
  isMobile,
}) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  const viewer = page.locator("haircut-360");
  await loaded(chosen(page, "Low Mullet"), "low-mullet");
  await page
    .getByRole("heading", { name: "Encontrá tu próximo look" })
    .evaluate((title) => title.scrollIntoView({ block: "start" }));
  await expect(viewer).toBeInViewport({ ratio: 1 });
  const before = await place(viewer);
  expect(before.width).toBeGreaterThanOrEqual(isMobile ? 360 - 2 * 16 : 550);
  await page.getByText("Taper", { exact: true }).click();
  await expect(chosen(page, "Taper")).toBeVisible();
  expect(await place(viewer)).toEqual(before);
  await loaded(chosen(page, "Taper"), "taper");
  expect(await place(viewer)).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a haircut that cannot be loaded does not show the previous one", async ({ page }) => {
  await page.route("**/cortes-360/img/taper/lg/**", (route) => route.abort());
  await page.goto("/");
  await loaded(chosen(page, "Low Mullet"), "low-mullet");
  await page.getByText("Taper", { exact: true }).click();
  const empty = () =>
    page.locator("haircut-360").evaluate((element) => {
      const canvas = element.shadowRoot!.querySelector("canvas")!;
      const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      return data.every((value) => value === 0);
    });
  await expect.poll(empty).toBe(true);
});

test("a haircut turns with the mouse, and goes back when it leaves", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones have no mouse");
  await page.goto("/");
  await page.getByText("Taper", { exact: true }).click();
  const viewer = chosen(page, "Taper");
  const start = await loaded(viewer, "taper");
  await viewer.hover({ position: { x: 20, y: 50 } });
  await expect.poll(() => picture(viewer)).not.toBe(start);
  await page.mouse.move(0, 0);
  await expect.poll(() => picture(viewer)).toBe(start);
});

test("a finger turns a haircut sideways, and scrolls the page up", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Only touch screens");
  await page.goto("/");
  await page.getByText("Taper", { exact: true }).click();
  const viewer = chosen(page, "Taper");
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
