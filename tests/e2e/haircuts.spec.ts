import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const NAMES = ["Low Mullet", "Burst Fade", "Mohicano", "Taper", "Slick Back", "Wolf Cut"];
const BEARDS = ["Italiana", "Short Boxed", "Stubble", "Van Dyke", "Beard Fade", "Ducktail"];

// Without movement, the viewer does not turn by itself.
test.use({ contextOptions: { reducedMotion: "reduce" } });

test.beforeEach(async ({ page }) => {
  // Browsers only remember the first 250 downloads, which are not all the haircuts.
  await page.addInitScript(() => performance.setResourceTimingBufferSize(2000));
  await page.route("https://www.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Weekend map" }),
  );
});

const choice = (page: Page, name: string) => page.getByRole("radio", { name });
const chosen = (page: Page, haircut: string, beard = "Sin barba") =>
  page.getByRole("img", { name: `${haircut}, ${beard}. Giralo con las flechas.` });

/** How many images to turn a haircut or a beard the page asked for. */
const downloads = (page: Page, look: string) =>
  page.evaluate((path) => {
    const urls = performance
      .getEntriesByType("resource")
      .map(({ name }) => name)
      .filter((name) => name.includes(path));
    // The route of beforeEach turns the cache off, so a haircut can be downloaded again.
    return new Set(urls).size;
  }, `/${look}/`);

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

test("a person chooses a haircut, sees it big, and turns it with the keys", async ({
  page,
  isMobile,
}) => {
  const failed: string[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/cortes-360/") && !response.ok()) failed.push(response.url());
  });
  await page.goto("/");
  await expect(page.getByRole("radio")).toHaveCount(isMobile ? 6 : 13);
  await expect(choice(page, "Low Mullet")).toBeChecked();
  await loaded(chosen(page, "Low Mullet"), "low-mullet");
  for (const cut of ["burst-fade", "mohicano", "taper", "slick-back", "wolf-cut", "italian"])
    expect(await downloads(page, cut)).toBe(0);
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
  expect(before.width).toBeGreaterThanOrEqual(isMobile ? 360 - 2 * 16 - 2 * 21 : 550);
  // The choices and the way to book are on the same screen.
  await expect(page.locator(".looks").getByRole("link")).toBeInViewport({ ratio: 1 });
  await page.getByText("Taper", { exact: true }).click();
  await expect(chosen(page, "Taper")).toBeVisible();
  expect(await place(viewer)).toEqual(before);
  await loaded(chosen(page, "Taper"), "taper");
  expect(await place(viewer)).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a haircut that cannot be loaded does not show the previous one", async ({
  page,
  isMobile,
}) => {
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
  // A beard does not float without a head.
  if (isMobile) await page.getByRole("button", { name: "Barba Sin barba" }).click();
  await page.getByText("Italiana", { exact: true }).click();
  await expect.poll(() => downloads(page, "italian")).toBe(48);
  await page.waitForLoadState("networkidle");
  expect(await empty()).toBe(true);
});

test("a person tries a beard on, over the haircut", async ({ page, isMobile }) => {
  await page.goto("/");
  const viewer = page.locator("haircut-360");
  const shaved = await loaded(viewer, "low-mullet");
  if (isMobile) await page.getByRole("button", { name: "Barba Sin barba" }).click();
  expect((await new AxeBuilder({ page }).include(".haircuts").analyze()).violations).toEqual([]);
  const seen = new Set([shaved]);
  for (const name of BEARDS) {
    await page.getByText(name, { exact: true }).last().click();
    await expect(choice(page, name)).toBeChecked();
    seen.add(
      await loaded(
        chosen(page, "Low Mullet", name),
        name === "Italiana" ? "italian" : name.toLowerCase().replace(" ", "-"),
      ),
    );
  }
  expect(seen.size).toBe(BEARDS.length + 1);
  if (isMobile) await expect(page.getByRole("button", { name: "Barba Ducktail" })).toBeVisible();

  await page.getByText("Sin barba", { exact: true }).last().click();
  await expect.poll(() => picture(viewer)).toBe(shaved);
});

test("a beard does not vanish while the head turns", async ({ page, isMobile }) => {
  await page.goto("/");
  const viewer = page.locator("haircut-360");
  await loaded(viewer, "low-mullet");
  /** How many pixels of the head are dark in each step of a whole turn. */
  const turn = async () => {
    const dark: number[] = [];
    for (let step = 0; step < 48; step++) {
      await viewer.press("ArrowLeft");
      dark.push(
        await viewer.evaluate(async (element) => {
          for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
          const canvas = element.shadowRoot!.querySelector("canvas")!;
          const { width, height } = canvas;
          const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
          let count = 0;
          for (let i = 0; i < data.length; i += 4)
            if (data[i + 3]! > 200 && data[i]! < 110) count++;
          return count / (width * height);
        }),
      );
    }
    return dark;
  };
  const shaved = await turn();
  if (isMobile) await page.getByRole("button", { name: "Barba Sin barba" }).click();
  await page.getByText("Italiana", { exact: true }).click();
  await loaded(viewer, "italian");
  const beard = (await turn()).map((dark, step) => dark - shaved[step]!);
  const largest = Math.max(...beard);
  expect(largest).toBeGreaterThan(0.02);
  beard.forEach((size, step) => {
    const change = Math.abs(size - beard.at(step - 1)!);
    expect(change / largest, `step ${step + 1}`).toBeLessThan(0.18);
  });
});

test("choosing a beard from behind turns the head to the front", async ({ page, isMobile }) => {
  await page.goto("/");
  const viewer = page.locator("haircut-360");
  const front = await loaded(viewer, "low-mullet");
  // A quarter of a turn. From the other side, it goes to the front by the shortest way.
  for (let step = 0; step < 12; step++) await viewer.press("ArrowLeft");
  await expect.poll(() => picture(viewer)).not.toBe(front);
  if (isMobile) await page.getByRole("button", { name: "Barba Sin barba" }).click();
  await page.getByText("Italiana", { exact: true }).click();
  await loaded(viewer, "italian");
  await page.getByText("Sin barba", { exact: true }).last().click();
  await expect.poll(() => picture(viewer)).toBe(front);
});

test("a haircut turns when the mouse drags it, and stays there", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones have no mouse");
  await page.goto("/");
  await page.getByText("Taper", { exact: true }).click();
  const viewer = chosen(page, "Taper");
  const start = await loaded(viewer, "taper");
  await viewer.hover({ position: { x: 20, y: 120 } });
  expect(await picture(viewer)).toBe(start);
  await page.mouse.down();
  await viewer.hover({ position: { x: 200, y: 120 } });
  await page.mouse.up();
  await expect.poll(() => picture(viewer)).not.toBe(start);
  const turned = await picture(viewer);
  await page.mouse.move(0, 0);
  expect(await picture(viewer)).toBe(turned);
});

test("a person sees the haircut in the whole screen", async ({ page }) => {
  await page.goto("/");
  const viewer = page.locator("haircut-360");
  await loaded(viewer, "low-mullet");
  const before = (await viewer.boundingBox())!;
  await page.getByRole("button", { name: "Ver en pantalla completa" }).click();
  const close = page.getByRole("button", { name: "Salir de la pantalla completa" });
  await expect(close).toBeVisible();
  const { width, height } = page.viewportSize()!;
  await expect.poll(() => viewer.boundingBox()).toMatchObject({ width, height });
  await close.click();
  await expect.poll(() => viewer.boundingBox()).toMatchObject({ width: before.width });
});

test("the button turns the head a bit each time, without movement", async ({ page }) => {
  await page.goto("/");
  const viewer = page.locator("haircut-360");
  const start = await loaded(viewer, "low-mullet");
  const button = page.getByRole("button", { name: "Dar una vuelta" });
  await button.click();
  await expect.poll(() => picture(viewer)).not.toBe(start);
  for (let press = 1; press < 8; press++) await button.click();
  await expect.poll(() => picture(viewer)).toBe(start);
});

test.describe("with movement", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });

  test("the haircut turns a bit by itself the first time, and then stops", async ({ page }) => {
    await page.goto("/");
    const viewer = page.locator("haircut-360");
    await viewer.scrollIntoViewIfNeeded();
    const seen = new Set<string>();
    await expect
      .poll(async () => seen.add(await picture(viewer)).size, { intervals: [100] })
      .toBeGreaterThan(4);
    await expect
      .poll(async () => {
        const before = await picture(viewer);
        await page.waitForTimeout(500);
        return before === (await picture(viewer));
      })
      .toBe(true);
  });

  test("the button gives the head a whole turn", async ({ page }) => {
    await page.goto("/");
    const viewer = page.locator("haircut-360");
    await loaded(viewer, "low-mullet");
    const angle = () =>
      viewer.evaluate((element) => (element as unknown as { angle: number }).angle);
    await page.getByRole("button", { name: "Dar una vuelta" }).click();
    const start = await angle();
    await expect.poll(async () => (await angle()) - start).toBeGreaterThan(120);
    await expect
      .poll(async () => {
        const before = await angle();
        await page.waitForTimeout(300);
        return before === (await angle());
      })
      .toBe(true);
    expect((await angle()) - start).toBeGreaterThan(300);
    expect((await angle()) - start).toBeLessThanOrEqual(360);
  });

  test("the head only keeps turning when it is let go while it moves", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Phones have no mouse");
    await page.goto("/");
    const viewer = page.locator("haircut-360");
    await loaded(viewer, "low-mullet");
    const angle = () =>
      viewer.evaluate((element) => (element as unknown as { angle: number }).angle);
    const drag = async (rest: number) => {
      await viewer.hover({ position: { x: 20, y: 120 } });
      await page.mouse.down();
      await viewer.hover({ position: { x: 220, y: 120 } });
      await page.waitForTimeout(rest);
      const before = await angle();
      await page.mouse.up();
      await page.waitForTimeout(500);
      return Math.abs((await angle()) - before);
    };
    expect(await drag(0)).toBeGreaterThan(5);
    expect(await drag(400)).toBe(0);
  });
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
  const paths = [
    backdrop!,
    "/cortes-360/img/muestras.webp",
    "/cortes-360/img/taper/sm/side/00.webp",
  ];
  for (const path of paths) {
    // A wrong session would be cleared here if the proxy checked it.
    const response = await request.get(path, {
      headers: { cookie: "sb-127-auth-token=wrong" },
    });
    expect(response.status(), path).toBe(200);
    expect(response.headers()["set-cookie"], path).toBeUndefined();
    expect(response.headers()["cache-control"], path).toContain("immutable");
  }
});
