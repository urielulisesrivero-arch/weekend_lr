import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";

/** The names of this file, so the test can delete what is left when it stops in the middle. */
const names: string[] = [];
test.afterEach(async () => {
  const { data } = await serviceClient()
    .from("barbers")
    .delete()
    .in("name", names.splice(0))
    .select("photo_id");
  const files = data?.flatMap(({ photo_id }) => (photo_id ? [`${photo_id}.jpg`] : [])) ?? [];
  if (files.length) await serviceClient().storage.from("barbers").remove(files);
});
function newName(start: string) {
  const name = `${start} ${randomUUID().slice(0, 8)}`;
  names.push(name);
  return name;
}

const section = (page: Page) => page.getByRole("region", { name: "Nuestros barberos" });
const card = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });
const facts = (page: Page) => section(page).getByRole("heading", { level: 3 });

test("an admin presents the barbers, and everyone sees them on the home page", async ({
  page,
  browser,
}) => {
  test.slow();
  const [lucas, ramiro] = [newName("Lucas"), newName("Ramiro")];
  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Barberos");
  await page.getByRole("link", { name: "Agregar un barbero" }).click();
  await expect(page.getByText("Estos datos son públicos.")).toBeVisible();

  // What was wrong is explained, and nothing that was written is lost.
  await page.getByLabel("Nombre").fill(lucas);
  await page.getByLabel("Especialidad").fill("Degradados y barba");
  await page.getByLabel("Días y horarios").fill("Martes a viernes, de 17:00 a 22:00");
  await page.getByLabel("Barbero desde el año").fill("3000");
  await page
    .getByLabel("Recorrido")
    .fill("Aprendió en Córdoba.\nTrabaja aquí desde el primer día.");
  await page
    .getByLabel("Instagram", { exact: true })
    .fill("https://www.instagram.com/Lucas.barber/");
  const buffer = await page.screenshot();
  const file = { name: "a.png", mimeType: "image/png", buffer };
  await page.getByLabel("Elegir una foto").setInputFiles(file);
  await expect(page.getByAltText("La foto que elegiste")).toBeVisible();
  await expect(page.getByLabel("Qué se ve en la foto")).toHaveCount(0);
  const add = page.getByRole("button", { name: "Agregar al inicio" });
  await add.click();
  await expect(page.getByText("Escribe un año entre 1950 y")).toBeVisible();
  await expect(page.getByLabel("Recorrido")).toHaveValue(/^Aprendió en Córdoba/);
  await expect(page.getByLabel("Días y horarios")).toHaveValue(/^Martes a viernes/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Barbero desde el año").fill("2015");
  await add.click();
  await expect(page.getByRole("status")).toHaveText("Guardamos el barbero.");
  await expect(card(page, lucas)).toContainText("Se ve en el inicio");

  // Only the name is required.
  await page.getByRole("link", { name: "Agregar un barbero" }).click();
  await page.getByLabel("Nombre").fill(ramiro);
  await add.click();
  await expect(card(page, ramiro)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Someone without an account. The cards do not fade in while their contrast is checked.
  const visitor = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  // The other tests can have barbers too.
  const shown = async () => {
    await visitor.goto("/");
    const all = await facts(visitor).allInnerTexts();
    return all.filter((name) => name === lucas || name === ramiro);
  };
  expect(await shown()).toEqual([lucas, ramiro]);
  const first = card(visitor, lucas);
  await expect(first).toContainText("Degradados y barba");
  await expect(first).toContainText("Martes a viernes, de 17:00 a 22:00");
  await expect(first).toContainText(/\d+ años de experiencia/);
  await expect(first).toContainText("Trabaja aquí desde el primer día.");
  await expect(first.getByRole("link")).toHaveAttribute(
    "href",
    "https://www.instagram.com/lucas.barber/",
  );
  const photo = first.locator("img");
  await photo.scrollIntoViewIfNeeded();
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  const address = (await photo.getAttribute("src"))!;
  expect((await new AxeBuilder({ page: visitor }).analyze()).violations).toEqual([]);

  // Together, so the barbers of another test are never in the middle.
  const start = -Math.floor(Math.random() * 1_000_000_000) - 2;
  for (const [index, name] of [lucas, ramiro].entries()) {
    const { error } = await serviceClient()
      .from("barbers")
      .update({ position: start + index })
      .eq("name", name);
    if (error) throw error;
  }
  await page.reload();
  await page.getByRole("button", { name: `Mover antes: ${ramiro}` }).click();
  await expect(page.getByText("Cambiamos el orden.")).toBeVisible();
  expect(await shown()).toEqual([ramiro, lucas]);
  await page.getByRole("button", { name: `Ocultar: ${ramiro}` }).click();
  await expect(card(page, ramiro)).toContainText("Oculto");
  expect(await shown()).toEqual([lucas]);
  // Not even an admin sees the hidden ones there.
  await page.goto("/");
  await expect(facts(page).filter({ hasText: lucas })).toBeVisible();
  await expect(page.getByText(ramiro)).toHaveCount(0);

  // Removing the photo also deletes its file.
  await page.goto("/admin/barbers");
  await page.getByRole("link", { name: `Editar: ${lucas}` }).click();
  await expect(page.getByLabel("Instagram", { exact: true })).toHaveValue("lucas.barber");
  await page.getByRole("button", { name: "Quitar la foto actual" }).click();
  await page.getByLabel("Especialidad").fill("");
  await page.getByLabel("Días y horarios").fill("");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("status")).toHaveText("Guardamos el barbero.");
  await expect(card(page, lucas).locator("img")).toHaveCount(0);
  await expect(card(page, lucas)).not.toContainText("Degradados");
  await expect(card(page, lucas)).not.toContainText("Martes");
  await expect(card(page, lucas)).toContainText("Aprendió en Córdoba.");
  expect((await visitor.request.get(address)).ok()).toBe(false);

  await page.getByRole("button", { name: `Borrar a ${lucas}` }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Borramos el barbero.")).toBeVisible();
  expect(await shown()).toEqual([]);
});

test("a customer cannot open the page of the barbers", async ({ page }) => {
  await page.goto("/admin/barbers");
  await expect(page).toHaveURL(/\/login/);
});
