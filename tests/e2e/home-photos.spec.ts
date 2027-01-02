import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { MANY_HOME_PHOTOS } from "@/features/home-photos/domain/home-photo";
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

/** Two that go together. No other photo has them, not even in the tests that run at the same time. */
function randomPositions() {
  const start = -Math.floor(Math.random() * 1_000_000_000) - 2;
  return [start, start + 1];
}

async function addPhoto(page: Page, alt: string) {
  names.push(alt);
  const buffer = await page.screenshot();
  const field = page.getByLabel("Elegir una foto");
  const added = page.getByText("Agregamos la foto al inicio.");
  const full = page.getByText(MANY_HOME_PHOTOS);
  // With the photos of the other tests there can be no room, until one of them deletes its own.
  await expect(async () => {
    if (await full.isVisible()) await page.reload();
    await field.setInputFiles({ name: "a.png", mimeType: "image/png", buffer }, { timeout: 1_000 });
    await page.getByLabel("Qué se ve en la foto").fill(alt);
    await page.getByRole("button", { name: "Agregar al inicio" }).click();
    await expect(added.or(full).first()).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: alt })).toBeVisible();
  }).toPass();
  await expect(field.or(full)).toBeVisible();
}

const SHOP = /^El local por dentro/;
const photos = (page: Page) => page.getByRole("group", { name: "Fotos de la barbería" });
/** While one takes the place of the other, both are in view. */
const shownPhoto = (page: Page) => photos(page).locator('[data-shown="true"] img');
const forward = (page: Page) => page.getByRole("button", { name: "Foto siguiente" });

/** The descriptions of the photos in the order that a visitor sees them, from the first one. */
async function readPhotos(page: Page) {
  await page.goto("/");
  const pause = page.getByRole("button", { name: "Pausar las fotos" });
  // The buttons and the photos go away when another test deletes its own, so nothing waits for long.
  const soon = { timeout: 1_000 };
  if (await pause.isVisible()) await pause.click(soon);
  const counter = photos(page).getByText(/^Foto \d+ de \d+$/);
  const first = (await shownPhoto(page).getAttribute("alt", soon))!;
  // Nothing to count: one photo, or only the one of the shop.
  if ((await counter.count()) === 0) return SHOP.test(first) ? [] : [first];
  const total = Number((await counter.innerText(soon)).split(" ").at(-1));
  const seen = [first];
  for (let position = 2; position <= total; position++) {
    await forward(page).click(soon);
    await expect(counter).toHaveText(`Foto ${position} de ${total}`, soon);
    seen.push((await shownPhoto(page).getAttribute("alt", soon))!);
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
  // The title is the last thing to arrive when the page changes.
  await expect(page).toHaveTitle(/./);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Someone without an account.
  const visitor = await (await browser.newContext()).newPage();
  // The other tests can have photos too.
  const shown = async () =>
    (await readPhotos(visitor)).filter((alt) => alt === first || alt === second);
  // The photos of another test can go away while the visitor looks at them.
  await expect(async () => expect(await shown()).toEqual([first, second])).toPass();
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);

  // Together, so the photos of another test, which also moves them, are never in the middle.
  const positions = randomPositions();
  for (const [index, alt] of [first!, second!].entries()) {
    const position = positions[index]!;
    const { error } = await serviceClient().from("home_photos").update({ position }).eq("alt", alt);
    if (error) throw error;
  }
  await page.reload();
  await page.getByRole("button", { name: `Mover antes: ${second}` }).click();
  await expect(page.getByText("Movimos la foto.")).toBeVisible();
  await expect(async () => expect(await shown()).toEqual([second, first])).toPass();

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
  let file: Buffer;
  test.beforeEach(async ({ page }) => {
    file = await page.screenshot({ type: "jpeg" });
    // Another test can delete the file of its photo while this one looks at it.
    await page.route("**/public/home/**", (route) =>
      route.fulfill({ contentType: "image/jpeg", body: file }),
    );
    const rows = randomPositions().map((position) => {
      const id = randomUUID();
      return { id, alt: `Foto ${id}`, position };
    });
    names.push(...rows.map(({ alt }) => alt));
    const { error } = await serviceClient().from("home_photos").insert(rows);
    if (error) throw error;
  });

  /** Opens the page and returns the name of the first photo, which is not the one of the shop. */
  async function open(page: Page) {
    await page.goto("/");
    await expect(photos(page).locator("img")).toHaveCount(2);
    const first = (await shownPhoto(page).getAttribute("alt"))!;
    expect(first).not.toMatch(SHOP);
    return first;
  }

  test("change by themselves, until the visitor pauses them", async ({ page }) => {
    await page.clock.install();
    const first = await open(page);
    const photo = shownPhoto(page);
    await expect(async () => {
      await page.clock.runFor(6_000);
      await expect(photo).not.toHaveAccessibleName(first, { timeout: 500 });
    }).toPass();

    await page.getByRole("button", { name: "Pausar las fotos" }).click();
    const name = (await photo.getAttribute("alt"))!;
    await page.clock.runFor(60_000);
    await expect(photo).toHaveAccessibleName(name);
    await expect(page.getByRole("button", { name: "Pasar las fotos solas" })).toBeVisible();
    await page.getByRole("button", { name: "Foto anterior" }).click();
    await expect(photo).not.toHaveAccessibleName(name);
  });

  test("do not move for the people who asked for less movement", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.clock.install();
    const first = await open(page);
    await expect(page.getByRole("button", { name: "Pasar las fotos solas" })).toBeVisible();
    await page.clock.runFor(60_000);
    await expect(shownPhoto(page)).toHaveAccessibleName(first);
    await forward(page).click();
    await expect(shownPhoto(page)).not.toHaveAccessibleName(first);
    // It still appears little by little, because that is not movement.
    const slide = photos(page).locator('[data-shown="true"]');
    await expect(slide).toHaveCSS("transition", /^opacity 0\.9s/);
    await expect(shownPhoto(page)).toHaveCSS("transform", "none");
  });

  test("wait for the one that the visitor asked for", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    let load = () => {};
    const slow = new Promise<void>((resolve) => (load = resolve));
    let firstAddress = "";
    await page.route("**/public/home/**", async (route) => {
      firstAddress ||= route.request().url();
      if (route.request().url() !== firstAddress) await slow;
      await route.fulfill({ contentType: "image/jpeg", body: file });
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(photos(page).locator("img")).toHaveCount(2);
    const first = (await shownPhoto(page).getAttribute("alt"))!;
    await forward(page).click();
    await page.waitForTimeout(300);
    await expect(shownPhoto(page)).toHaveAccessibleName(first);
    load();
    await expect(shownPhoto(page)).not.toHaveAccessibleName(first);
  });

  for (const moment of ["before", "after"]) {
    test(`go to the second one when the first one fails ${moment} the page starts`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      let fail = () => {};
      const late = new Promise<void>((resolve) => (fail = resolve));
      let firstAddress = "";
      await page.route("**/public/home/**", async (route) => {
        firstAddress ||= route.request().url();
        if (route.request().url() !== firstAddress) return route.fallback();
        if (moment === "after") await late;
        await route.abort();
      });
      await page.goto("/", { waitUntil: "domcontentloaded" });
      if (moment === "after") {
        // The page only asks for the second one once it starts.
        await expect(photos(page).locator("img")).toHaveCount(2);
        await expect(shownPhoto(page)).toHaveAttribute("src", firstAddress);
        fail();
      }
      await expect(shownPhoto(page)).not.toHaveAttribute("src", firstAddress);
      await expect(shownPhoto(page)).not.toHaveAccessibleName(SHOP);
      await expect(photos(page).locator(`img[src="${firstAddress}"]`)).toHaveCount(0);
    });
  }

  test("leave the one of the shop when none of them loads", async ({ page }) => {
    await page.route("**/public/home/**", (route) => route.abort());
    await page.goto("/");
    await expect(shownPhoto(page)).toHaveAccessibleName(SHOP);
    await expect(photos(page).locator("img")).toHaveCount(1);
    await expect(forward(page)).toHaveCount(0);
  });

  test("have their buttons out of the photo and of the text", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    const buttons = photos(page).getByRole("button");
    const others = [
      shownPhoto(page),
      page.getByRole("heading", { level: 1 }).locator("svg"),
      page.getByText("Distinguí tu estilo"),
      page.getByRole("link", { name: "Crear cuenta" }),
    ];
    for (const width of [320, 360, 768, 960, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(buttons).toHaveCount(3);
      for (const button of await buttons.all()) {
        const a = (await button.boundingBox())!;
        for (const other of others) {
          const b = (await other.boundingBox())!;
          const apart =
            a.x >= b.x + b.width ||
            b.x >= a.x + a.width ||
            a.y >= b.y + b.height ||
            b.y >= a.y + a.height;
          expect(apart, `${width}: ${await button.getAttribute("aria-label")}`).toBe(true);
        }
      }
    }
  });

  test("change with a finger", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const first = await open(page);
    const photo = shownPhoto(page);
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
    await expect(photo).toHaveAccessibleName(first);
    await swipe(-100, 10);
    await expect(photo).not.toHaveAccessibleName(first);
    await swipe(100, 10);
    await expect(photo).toHaveAccessibleName(first);
  });
});
