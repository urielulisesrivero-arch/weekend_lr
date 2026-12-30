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
  const shown = async () => {
    await visitor.goto("/");
    const photos = visitor.getByRole("region", { name: "Nuestro trabajo" }).getByRole("img");
    const all = await photos.evaluateAll((items) => items.map((item) => item.getAttribute("alt")));
    // The other tests can have photos too.
    return all.filter((alt) => alt === first || alt === second);
  };
  expect(await shown()).toEqual([first, second]);
  const photo = visitor.getByRole("img", { name: first });
  await photo.scrollIntoViewIfNeeded();
  // It loads, small, and nothing blocks it.
  await expect
    .poll(() => photo.evaluate((item: HTMLImageElement) => item.naturalWidth))
    .toBeGreaterThan(0);
  expect(await photo.evaluate((item: HTMLImageElement) => item.naturalWidth)).toBeLessThanOrEqual(
    800,
  );
  const address = (await photo.getAttribute("src"))!;
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);

  // The photo of another test can be in the middle.
  await expect(async () => {
    await page.getByRole("button", { name: `Mover antes: ${second}` }).click();
    await expect(page.getByText("Movimos la foto.")).toBeVisible();
    expect(await shown()).toEqual([second, first]);
  }).toPass();

  await page.getByRole("button", { name: `Borrar la foto: ${first}` }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Borramos la foto.")).toBeVisible();
  await expect(page.getByText(first!)).toHaveCount(0);
  expect(await shown()).toEqual([second]);
  expect((await visitor.request.get(address)).ok()).toBe(false);
});
