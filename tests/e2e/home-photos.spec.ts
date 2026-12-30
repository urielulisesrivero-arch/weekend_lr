import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";

/** Every photo of this file has it, so the test can delete what is left when it stops in the middle. */
const names: string[] = [];
test.afterEach(async () => {
  const photos = serviceClient().from("home_photos");
  const { data } = await photos.delete().in("alt", names.splice(0)).select("id");
  if (data?.length) {
    const files = data.map(({ id }) => `${id}.jpg`);
    await serviceClient().storage.from("home").remove(files);
  }
});

async function addPhoto(page: Page, alt: string) {
  names.push(alt);
  const buffer = await page.screenshot();
  await page
    .getByLabel("Elegir una foto")
    .setInputFiles({ name: "a.png", mimeType: "image/png", buffer });
  await page.getByLabel("Qué se ve en la foto").fill(alt);
  await page.getByRole("button", { name: "Agregar al inicio" }).click();
  await expect(page.getByText("Agregamos la foto al inicio.")).toBeVisible();
  await expect(page.getByLabel("Elegir una foto")).toBeVisible();
}

const SHOP = /^El local por dentro/;
const photos = (page: Page) => page.getByRole("group", { name: "Fotos de la barbería" });
/** While one takes the place of the other, both are in view. */
const shownPhoto = (page: Page) => photos(page).locator('[data-shown="true"] img');
const forward = (page: Page) => page.getByRole("button", { name: "Foto siguiente" });

/** The descriptions of the photos in the order that a visitor sees them, from the first one. */
async function readPhotos(page: Page) {
  await page.goto("/");
  await expect(shownPhoto(page)).toHaveAccessibleName(SHOP);
  const counter = photos(page).getByText(/^Foto \d+ de \d+$/);
  if ((await counter.count()) === 0) return [];
  const pause = page.getByRole("button", { name: "Pausar las fotos" });
  if (await pause.isVisible()) await pause.click();
  const total = Number((await counter.innerText()).split(" ").at(-1));
  const seen: string[] = [];
  for (let position = 2; position <= total; position++) {
    await forward(page).click();
    await expect(counter).toHaveText(`Foto ${position} de ${total}`, { timeout: 1_000 });
    seen.push((await shownPhoto(page).getAttribute("alt"))!);
  }
  return seen;
}

test("an admin adds, orders, and deletes the photos of the home page", async ({
  page,
  browser,
}) => {
  test.slow();
  const [first, second] = ["Primera", "Segunda"].map((name) => `${name} ${randomUUID()}`);
  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Fotos");
  await expect(page.getByRole("button", { name: "Agregar al inicio" })).toBeDisabled();
  await expect(page.getByText("pídeles permiso antes")).toBeVisible();
  await addPhoto(page, first!);
  await addPhoto(page, second!);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Someone without an account.
  const visitor = await (await browser.newContext()).newPage();
  // The other tests can have photos too.
  const shown = async () =>
    (await readPhotos(visitor)).filter((alt) => alt === first || alt === second);
  // The photos of another test can go away while the visitor looks at them.
  await expect(async () => expect(await shown()).toEqual([first, second])).toPass();
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);

  // The photo of another test can be in the middle, or go away while the visitor looks at them.
  await expect(async () => {
    if ((await shown())[0] === first) {
      await page.getByRole("button", { name: `Mover antes: ${second}` }).click();
      await expect(page.getByText("Movimos la foto.")).toBeVisible();
    }
    expect(await shown()).toEqual([second, first]);
  }).toPass();

  const address = (await visitor.locator(`img[alt="${first}"]`).getAttribute("src"))!;
  expect((await visitor.request.get(address)).ok()).toBe(true);
  await page.getByRole("button", { name: `Borrar la foto: ${first}` }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Borramos la foto.")).toBeVisible();
  await expect(page.getByText(first!)).toHaveCount(0);
  await expect(async () => expect(await shown()).toEqual([second])).toPass();
  expect((await visitor.request.get(address)).ok()).toBe(false);
});

test.describe("the photos at the top", () => {
  test.beforeEach(async ({ page }) => {
    const id = randomUUID();
    const file = await page.screenshot({ type: "jpeg" });
    const service = serviceClient();
    const upload = await service.storage
      .from("home")
      .upload(`${id}.jpg`, file, { contentType: "image/jpeg" });
    if (upload.error) throw upload.error;
    const alt = `Foto ${id}`;
    names.push(alt);
    // Before the ones of the other tests, so it is always the second one.
    const position = -Math.floor(Math.random() * 1_000_000_000);
    const { error } = await service.from("home_photos").insert({ id, alt, position });
    if (error) throw error;
  });

  test("change by themselves, until the visitor pauses them", async ({ page }) => {
    await page.clock.install();
    await page.goto("/");
    const photo = shownPhoto(page);
    await expect(photo).toHaveAccessibleName(SHOP);
    // The next one has to load first.
    await expect(photos(page).locator("img")).toHaveCount(2);
    await expect(async () => {
      await page.clock.runFor(6_000);
      await expect(photo).toHaveAccessibleName(/^(?!El local)/, { timeout: 500 });
    }).toPass();

    await page.getByRole("button", { name: "Pausar las fotos" }).click();
    const name = await photo.getAttribute("alt");
    await page.clock.runFor(60_000);
    await expect(photo).toHaveAccessibleName(name!);
    await expect(page.getByRole("button", { name: "Pasar las fotos solas" })).toBeVisible();
    await page.getByRole("button", { name: "Foto anterior" }).click();
    await expect(photo).toHaveAccessibleName(SHOP);
  });

  test("do not move for the people who asked for less movement", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.install();
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Pasar las fotos solas" })).toBeVisible();
    await expect(photos(page).locator("img")).toHaveCount(2);
    await page.clock.runFor(60_000);
    const photo = shownPhoto(page);
    await expect(photo).toHaveAccessibleName(SHOP);
    await forward(page).click();
    await expect(photo).toHaveAccessibleName(/^(?!El local)/);
  });

  test("wait for the one that the visitor asked for", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    let load = () => {};
    const slow = new Promise<void>((resolve) => (load = resolve));
    await page.route("**/public/home/**", async (route) => {
      await slow;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(photos(page).locator("img")).toHaveCount(2);
    // The photo does not load yet, so the one of the shop stays.
    await forward(page).click();
    await page.waitForTimeout(300);
    await expect(shownPhoto(page)).toHaveAccessibleName(SHOP);
    load();
    await expect(shownPhoto(page)).toHaveAccessibleName(/^(?!El local)/);
  });

  test("skip the ones that do not load", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/public/home/**", (route) => route.abort());
    await page.goto("/");
    await expect(shownPhoto(page)).toHaveAccessibleName(SHOP);
    // Only the one of the shop is left, after skipping all the other ones.
    await expect(async () => {
      if (await forward(page).isVisible()) await forward(page).click({ timeout: 500 });
      await expect(forward(page)).toHaveCount(0, { timeout: 500 });
    }).toPass();
    await expect(shownPhoto(page)).toHaveAccessibleName(SHOP);
  });

  test("change with a finger", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const photo = shownPhoto(page);
    await expect(photos(page).locator("img")).toHaveCount(2);
    const swipe = (x: number, y: number) =>
      photos(page).evaluate(
        (box, move) => {
          const send = (type: string, clientX: number, clientY: number) => {
            const touch = new Touch({ identifier: 1, target: box, clientX, clientY });
            const touches = type === "touchend" ? [] : [touch];
            const changed = { touches, changedTouches: [touch], bubbles: true };
            box.dispatchEvent(new TouchEvent(type, changed));
          };
          send("touchstart", 200, 200);
          send("touchend", 200 + move.x, 200 + move.y);
        },
        { x, y },
      );
    // Going down the page, or a tap.
    await swipe(-50, 200);
    await swipe(-5, 0);
    await expect(photo).toHaveAccessibleName(SHOP);
    await swipe(-100, 10);
    await expect(photo).toHaveAccessibleName(/^(?!El local)/);
    await swipe(100, 10);
    await expect(photo).toHaveAccessibleName(SHOP);
  });
});
