import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsCustomer } from "./accounts";

const NOTICE = "No tienes conexión. Podrás enviar tus cambios cuando vuelva.";

/** Waits until the page that opens without a connection is on the device. */
const offlinePageReady = (page: Page) =>
  page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise((resolve) =>
      navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
    );
  });

test("the site can be installed, with the name and icons of the shop", async ({ page }) => {
  await page.goto("/");
  const client = await page.context().newCDPSession(page);
  const { installabilityErrors } = await client.send("Page.getInstallabilityErrors");
  // The tests run in a private window, which cannot install anything.
  expect(installabilityErrors.filter(({ errorId }) => errorId !== "in-incognito")).toEqual([]);

  const link = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await page.request.get(link!)).json();
  expect(manifest).toMatchObject({ name: "Weekend Clothing and Barber", short_name: "Weekend" });
  // Both give the bar of the app the color of the header.
  const bar = page.locator('meta[name="theme-color"]').first();
  await expect(bar).toHaveAttribute("content", manifest.theme_color);
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  const icons = [...manifest.icons, { src: apple, sizes: "180x180" }];
  for (const { src, sizes } of icons) {
    const size = await page.evaluate(async (address) => {
      const image = new Image();
      image.src = address;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, src);
    expect(size, src).toBe(sizes);
  }
});

test("without a connection, a page explains it and comes back on its own", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await offlinePageReady(page);
  await context.setOffline(true);
  await expect(page.getByText(NOTICE)).toBeVisible();

  await page.getByRole("link", { name: "Iniciar sesión" }).click();
  await expect(page.getByRole("heading", { name: "No tienes conexión" })).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }

  // The device says that it is online before the site answers.
  await page.evaluate(() => dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "No tienes conexión" })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  await expect(page.getByText(NOTICE)).toBeHidden();
});

test("a form without a connection is not sent, and keeps what the person wrote", async ({
  page,
  context,
}) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/profile");
  await offlinePageReady(page);
  const name = page.getByLabel("Nombre y apellido completos");
  const save = page.getByRole("button", { name: "Guardar cambios" });
  const phoneCheck = page.getByRole("dialog", { name: "¿Este es tu número?" });
  await name.fill("Ana Sin Conexión");
  await save.click();
  await expect(phoneCheck).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(NOTICE)).toBeVisible();
  let warning = "";
  page.once("dialog", (dialog) => {
    warning = dialog.message();
    return dialog.accept();
  });
  await phoneCheck.getByRole("button", { name: "Sí, es correcto" }).click();
  expect(warning).toContain("no se envió");
  await expect(name).toHaveValue("Ana Sin Conexión");

  await context.setOffline(false);
  await expect(page.getByText(NOTICE)).toBeHidden();
  await save.click();
  await phoneCheck.getByRole("button", { name: "Sí, es correcto" }).click();
  await expect(page.getByText("Guardamos tus datos.")).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Ana Sin Conexión");
});

test("an error while sending a form explains what to do", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/profile");
  // The device believes that it has a connection, but the site does not answer.
  await page.route("**/profile", (route) => route.abort());
  await page.getByRole("button", { name: "Quiero recibir novedades y promociones" }).click();
  await expect(page.getByRole("heading", { name: "Algo salió mal" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.unroute("**/profile");
  await page.getByRole("button", { name: "Volver a cargar" }).click();
  await expect(page.getByText("No las recibes.")).toBeVisible();
});

test("the device keeps no pages or data of the person", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await offlinePageReady(page);
  for (const path of ["/profile", "/bookings", "/points", "/bookings/new"]) {
    const response = await page.goto(path);
    expect(response!.headers()["cache-control"], path).toContain("no-store");
  }
  const saved = await page.evaluate(async () => {
    const addresses: string[] = [];
    for (const name of await caches.keys()) {
      for (const { url } of await (await caches.open(name)).keys()) {
        addresses.push(new URL(url).pathname);
      }
    }
    return { addresses, local: localStorage.length, session: sessionStorage.length };
  });
  expect(saved).toEqual({ addresses: ["/offline.html"], local: 0, session: 0 });
});
