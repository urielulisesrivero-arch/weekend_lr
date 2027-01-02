import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer, serviceClient } from "./accounts";
import { calendar, chooseDay } from "./calendar";
import { openAdminSection } from "./admin-section";

const receipt = {
  name: "comprobante.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4 test"),
};

test("a customer books a day after uploading the receipt, and sees it pending", async ({
  page,
}) => {
  await loginAsCustomer(page, await createAccount());
  await page.getByRole("link", { name: "Mis turnos" }).click();
  await expect(page.getByText("Todavía no tienes turnos.")).toBeVisible();
  await page.locator("p").getByRole("link", { name: "Reservar un turno" }).click();

  const reserve = page.getByRole("button", { name: "Reservar" });
  await expect(reserve).toBeDisabled();
  await page.getByRole("radio", { name: "Corte y barba $17.000" }).check();
  await expect(page.getByText("Total a transferir $17.000")).toBeVisible();

  // Every Sunday is closed in the starting schedule, and Saturdays only open in the afternoon.
  const days = calendar(page);
  await expect(days.getByRole("radio")).toHaveCount(30);
  await expect(days.getByRole("radio", { name: /^Domingo .*, cerrado$/ }).first()).toBeDisabled();
  // Not the last one, because the tests of the schedule close the last dates.
  const label = await days
    .getByRole("radio", { name: /^Sábado/, disabled: false })
    .nth(1)
    .getAttribute("aria-label");
  const saturday = label!.split(",")[0]!;
  await days.getByRole("radio", { name: saturday }).check();
  await expect(page.getByText("Ese día atendemos de 16:00 a 22:00")).toBeVisible();
  await expect(reserve).toBeDisabled();

  const file = page.getByLabel("Comprobante");
  await file.setInputFiles({ ...receipt, name: "nota.txt", mimeType: "text/plain" });
  await expect(page.getByText("Sube una imagen o un PDF.")).toBeVisible();
  await expect(reserve).toBeDisabled();

  await file.setInputFiles(receipt);
  await expect(page.getByText("Comprobante subido")).toBeVisible();
  await reserve.click();

  await expect(page.getByRole("heading", { name: "Mis turnos" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Reservamos tu turno");
  const booking = page.getByRole("listitem").filter({ hasText: saturday });
  await expect(booking).toContainText("Corte y barba");
  await expect(booking).toContainText("$17.000");
  await expect(booking).toContainText("Pendiente");
});

test("a customer does not see the bookings of another customer", async ({ page, browser }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
  await chooseDay(page, 0);
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);

  const context = await browser.newContext();
  const other = await context.newPage();
  await loginAsCustomer(other, await createAccount());
  await other.goto("/bookings");
  await expect(other.getByText("Todavía no tienes turnos.")).toBeVisible();
  await context.close();
});

test("a customer is warned when the price changes before booking", async ({ page, browser }) => {
  const name = `Corte ${randomUUID().slice(0, 8)}`;
  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await openAdminSection(admin, "Servicios");
  const add = admin.getByRole("form", { name: "Agregar servicio" });
  await add.getByLabel("Nombre").fill(name);
  await add.getByLabel("Precio").fill("15.000");
  await add.getByLabel("Puntos").fill("100");
  await add.getByRole("button").click();
  await expect(add.getByRole("status")).toContainText(name);

  await loginAsCustomer(page, await createAccount());
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: `${name} $15.000` }).check();
  await chooseDay(page, 0);
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await expect(page.getByText("Comprobante subido")).toBeVisible();

  const edit = admin.getByRole("form", { name: `Editar ${name}` });
  await edit.getByLabel("Precio").fill("20.000");
  await edit.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(edit.getByRole("status")).toBeVisible();

  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByText("El precio de este servicio cambió")).toBeVisible();
  await expect(page.getByText("Total a transferir $20.000")).toBeVisible();
  await page.goto("/bookings");
  await expect(page.getByText("Todavía no tienes turnos.")).toBeVisible();

  // Other tests book from the same list of services.
  await admin.getByRole("button", { name: `Desactivar ${name}` }).click();
  await expect(admin.getByRole("button", { name: `Activar ${name}`, exact: true })).toBeVisible();
  await context.close();
});

test("a customer can choose the same receipt again when the upload fails", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/bookings/new");
  const file = page.getByLabel("Comprobante");
  await page.route("**/storage/v1/object/**", (route) => route.abort());
  await file.setInputFiles(receipt);
  await expect(page.getByText("No pudimos subir el comprobante")).toBeVisible();

  await page.unroute("**/storage/v1/object/**");
  // Browsers only report a change when the field does not already hold that file.
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Subir comprobante" }).click();
  await expect(file).toHaveValue("");
  await (await chooser).setFiles(receipt);
  await expect(page.getByText("Comprobante subido")).toBeVisible();
});

test("a customer always sees which receipt is uploaded, and can change it", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
  await chooseDay(page, 0);
  const file = page.getByLabel("Comprobante");
  const preview = page.getByRole("img", { name: "Vista previa del comprobante" });
  const reserve = page.getByRole("button", { name: "Reservar" });
  const image = { name: "captura.png", mimeType: "image/png", buffer: await page.screenshot() };

  await file.setInputFiles(image);
  await expect(page.getByText("Comprobante subido: captura.png")).toBeVisible();
  await expect
    .poll(() => preview.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Opening the window and closing it changes nothing.
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Cambiar comprobante" }).click();
  await (await chooser).setFiles([]);
  await expect(page.getByText("Comprobante subido: captura.png")).toBeVisible();
  await expect(preview).toBeVisible();
  await expect(reserve).toBeEnabled();

  // Neither does a file that cannot be used, nor an upload that fails.
  await file.setInputFiles({ ...receipt, name: "nota.txt", mimeType: "text/plain" });
  await expect(page.getByText("Sube una imagen o un PDF. Sigue el comprobante")).toBeVisible();
  await expect(page.getByText("Comprobante subido: captura.png")).toBeVisible();
  await expect(reserve).toBeEnabled();
  await page.route("**/storage/v1/object/**", (route) => route.abort());
  await file.setInputFiles(receipt);
  await expect(page.getByText("No pudimos subir el comprobante.")).toBeVisible();
  await expect(page.getByText("Comprobante subido: captura.png")).toBeVisible();
  await expect(reserve).toBeEnabled();
  await page.unroute("**/storage/v1/object/**");

  await file.setInputFiles(receipt);
  await expect(page.getByText("Comprobante subido: comprobante.pdf")).toBeVisible();
  await expect(page.getByText("No pudimos subir el comprobante.")).toBeHidden();
  await expect(preview).toBeHidden();
  await reserve.click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
});

test("a customer copies the total, which changes with the service", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await loginAsCustomer(page, await createAccount());
  await page.goto("/bookings/new");
  const copy = page.getByRole("button", { name: "Copiar total" });
  await expect(page.getByRole("heading", { name: "Datos para transferir" })).toBeVisible();
  await expect(copy).toHaveCount(0);
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const notice = page.getByRole("status").filter({ hasText: "Copiado." });
  await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
  await copy.click();
  await expect(notice).toBeVisible();
  expect(await clipboard()).toBe("10000");

  await page.getByRole("radio", { name: "Corte y barba $17.000" }).check();
  // The old total is the one that was copied.
  await expect(notice).toHaveCount(0);
  await copy.click();
  await expect(notice).toBeVisible();
  expect(await clipboard()).toBe("17000");
});

test("a receipt that no booking uses is deleted after a day", async ({ page, request }) => {
  const customer = await createAccount();
  await loginAsCustomer(page, customer);
  const profile = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", customer.email)
    .single();
  const folder: string = profile.data!.id;
  const count = async () => {
    const { data, error } = await serviceClient().storage.from("receipts").list(folder);
    if (error) throw error;
    return data.length;
  };
  /** Makes the receipts of this customer look older. The API cannot change their date. */
  const age = (time: string) =>
    // Windows cannot run npx like this, so Node.js runs the CLI.
    execFileSync(process.execPath, [
      "node_modules/supabase/dist/supabase.js",
      "db",
      "query",
      `update storage.objects set created_at = now() - interval '${time}' where name like '${folder}/%'`,
    ]);
  const clean = (secret: string) =>
    request.get("/api/cron/receipts", { headers: { Authorization: `Bearer ${secret}` } });
  /** Like a person, who opens the window to choose a file. */
  const choose = async () => {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: /^(Subir|Cambiar) comprobante/ }).click();
    await (await chooser).setFiles(receipt);
    await expect(page.getByText("Comprobante subido")).toBeVisible();
  };
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
  await chooseDay(page, 0);
  await choose();
  await choose();
  await expect.poll(count).toBe(2);

  expect((await clean("wrong")).status()).toBe(401);
  expect((await request.get("/api/cron/receipts")).status()).toBe(401);
  expect((await clean("test")).status()).toBe(200);
  expect(await count()).toBe(2);
  age("26 hours");
  expect((await clean("test")).status()).toBe(200);
  expect(await count()).toBe(0);

  // The page was open all that time, so it asks for the receipt again. The same file works.
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByText("No encontramos el comprobante.")).toBeVisible();
  await choose();
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  age("1 year");
  expect((await clean("test")).status()).toBe(200);
  expect(await count()).toBe(1);
});

test("the notice of a new booking is shown only once", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  const notice = page.getByText("Reservamos tu turno.");
  const book = async () => {
    await page.getByRole("navigation").getByRole("link", { name: "Reservar" }).click();
    await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
    // Not today, because it could not be cancelled.
    await chooseDay(page, 2);
    await page.getByLabel("Comprobante").setInputFiles(receipt);
    await page.getByRole("button", { name: "Reservar turno", exact: true }).click();
    await expect(notice).toBeVisible();
    await expect(page).toHaveURL(/\/bookings$/);
  };

  await book();
  await page.getByRole("button", { name: /^Cancelar/ }).click();
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Cancelamos tu turno.")).toBeVisible();
  await expect(notice).toBeHidden();

  await book();
  await page.getByRole("link", { name: "Mis puntos" }).click();
  await expect(page.getByRole("heading", { name: "Mis puntos" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await expect(notice).toBeHidden();

  await book();
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(notice).toBeHidden();
});

test("the form says what is missing, and that the booking is being sent", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/bookings/new");
  // Screen readers announce the changes of a status.
  const status = page.getByRole("status").filter({ hasText: /reserva/i });
  await expect(status).toHaveText("Para reservar falta: el servicio, el día y el comprobante.");
  await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
  await expect(status).toHaveText("Para reservar falta: el día y el comprobante.");
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await expect(status).toHaveText("Para reservar falta: el día.");
  const button = page.getByRole("button", { name: /^Reserva/ });
  await expect(button).toBeDisabled();
  await expect(button).toHaveAccessibleDescription("Para reservar falta: el día.");
  await chooseDay(page, 2);
  await expect(status).toBeHidden();

  // Holds the booking, to see the page while it is sent.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let sent = 0;
  await page.route("**/bookings/new", async (route) => {
    if (route.request().method() === "POST") {
      sent++;
      await held;
    }
    await route.continue();
  });
  await button.dblclick();
  await expect(button).toHaveText("Reservando…");
  await expect(button).toBeDisabled();
  await expect(status).toHaveText("Estamos reservando tu turno.");
  release();
  await expect(page.getByText("Reservamos tu turno.")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  expect(sent).toBe(1);
});
