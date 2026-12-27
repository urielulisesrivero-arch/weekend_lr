import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";
import { inbox, limitEmails } from "./inbox";

async function createReader(changes: Record<string, unknown> = {}) {
  const person = await createAccount();
  const { error } = await serviceClient()
    .from("profiles")
    .update({ news_accepted_at: new Date().toISOString(), ...changes })
    .eq("email", person.email);
  if (error) throw error;
  return person;
}

async function preview(page: Page, subject: string, body: string) {
  await page.getByLabel("Asunto").fill(subject);
  await page.getByLabel("Mensaje", { exact: true }).fill(body);
  await page.getByRole("button", { name: "Ver vista previa" }).click();
}
const send = (page: Page) => page.getByRole("button", { name: /^Enviar a \d+ persona/ });

test("an admin previews a message and sends it to the customers who accepted", async ({
  page,
  browser,
}) => {
  const reader = await createReader();
  const other = await createAccount();
  const id = randomUUID().slice(0, 8);
  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Novedades");

  await preview(page, `Hola {nombre} ${id}`, "Hola {nombre}:\n\nEl sábado <hay> promo.");
  const shown = page.getByRole("form", { name: "Vista previa" });
  await expect(shown).toContainText(`Hola Ana ${id}`);
  await expect(shown).toContainText("El sábado <hay> promo.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Going back keeps the text, and nothing is sent yet.
  await page.getByRole("button", { name: "Cambiar el mensaje" }).click();
  await expect(page.getByLabel("Asunto")).toHaveValue(`Hola {nombre} ${id}`);
  await page.getByRole("button", { name: "Ver vista previa" }).click();
  await expect(send(page)).toBeVisible();
  expect(await inbox(reader)).toEqual([]);

  await send(page).click();
  await expect(page.getByRole("status")).toContainText(/Enviado a \d+ personas?\.$/);
  await expect(page.getByRole("heading", { name: `Hola {nombre} ${id}` })).toBeVisible();
  const mine = (await inbox(reader)).filter((email) => email.subject.endsWith(id));
  expect(mine).toHaveLength(1);
  expect(mine[0]!.subject).toBe(`Hola Ana ${id}`);
  expect(mine[0]!.html).toContain("&#60;hay&#62;");
  expect(await inbox(other)).toEqual([]);

  // The link of the email unsubscribes that person.
  const context = await browser.newContext();
  const visitor = await context.newPage();
  await visitor.goto(new URL(/http[^"]+unsubscribe[^"]+/.exec(mine[0]!.html)![0]).toString());
  await visitor.getByRole("button", { name: "Dejar de recibir novedades" }).click();
  await expect(visitor.getByText("Ya no vas a recibir novedades")).toBeVisible();
  await context.close();
});

/** A photo from a phone: large, and with the place where it was taken. */
async function phonePhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 3000, height: 2000 });
    const context = canvas.getContext("2d")!;
    context.fillStyle = "teal";
    context.fillRect(0, 0, 3000, 2000);
    return canvas.toDataURL("image/jpeg").split(",")[1]!;
  });
  const image = Buffer.from(base64, "base64");
  const place = Buffer.from("GPS -29.41,-66.85");
  const comment = Buffer.from([0xff, 0xfe, 0, place.length + 2, ...place]);
  // After the two bytes that start every JPEG.
  const buffer = Buffer.concat([image.subarray(0, 2), comment, image.subarray(2)]);
  return { name: "corte.jpg", mimeType: "image/jpeg", buffer };
}

test("an admin adds a photo, and it arrives in the email", async ({ page }) => {
  const reader = await createReader();
  const subject = `Foto ${randomUUID().slice(0, 8)}`;
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/news");
  await page
    .getByLabel("Elegir una foto")
    .setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await expect(page.getByText("El archivo no es una imagen.")).toBeVisible();
  await page
    .getByLabel("Elegir una foto")
    .setInputFiles({ name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from("broken") });
  await expect(page.getByText("No pudimos leer la foto.")).toBeVisible();

  const photo = await phonePhoto(page);
  await page.getByLabel("Elegir una foto").setInputFiles(photo);
  await expect(page.getByRole("img", { name: "La foto que elegiste" })).toBeVisible();
  await page.getByRole("button", { name: "Quitar la foto" }).click();
  await expect(page.getByLabel("Qué se ve en la foto")).toHaveCount(0);
  await page.getByLabel("Elegir una foto").setInputFiles(photo);
  await page.getByLabel("Qué se ve en la foto").fill("Un corte nuevo");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await preview(page, subject, "Mira este corte:");
  const shown = page.getByRole("form", { name: "Vista previa" });
  await expect(shown.getByRole("img", { name: "Un corte nuevo" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // Going back keeps the photo and its description.
  await page.getByRole("button", { name: "Cambiar el mensaje" }).click();
  await expect(page.getByRole("img", { name: "La foto que elegiste" })).toBeVisible();
  await expect(page.getByLabel("Qué se ve en la foto")).toHaveValue("Un corte nuevo");
  // Another photo needs its own description.
  await page.getByLabel("Cambiar la foto").setInputFiles(photo);
  await expect(page.getByLabel("Qué se ve en la foto")).toHaveValue("");
  await page.getByLabel("Qué se ve en la foto").fill("Otro corte");
  await page.getByRole("button", { name: "Ver vista previa" }).click();

  // Whoever gets the message later sees the same photo.
  await limitEmails(subject, true);
  await send(page).click();
  const resume = page.getByRole("button", { name: `Seguir enviando: ${subject}` });
  await expect(resume).toBeVisible();
  // The next message starts without the photo.
  await expect(page.getByLabel("Elegir una foto")).toBeVisible();
  await limitEmails(subject, false);
  await resume.click();
  await expect(resume).toHaveCount(0);

  const email = (await inbox(reader)).find((item) => item.subject === subject)!;
  const [, url, alt] = /<img src="([^"]+)" alt="([^"]+)"/.exec(email.html)!;
  expect(alt).toBe("Otro corte");
  // Without a session, like an email app.
  const response = await fetch(url!);
  expect(response.headers.get("content-type")).toBe("image/jpeg");
  const saved = Buffer.from(await response.arrayBuffer());
  expect(saved.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  expect(saved.includes("GPS")).toBe(false);
  expect(saved.length).toBeLessThan(photo.buffer.length);
  const item = page.getByRole("listitem").filter({ hasText: subject });
  await item.getByText("Ver el mensaje").click();
  await expect(item.getByRole("img", { name: "Otro corte" })).toBeVisible();
});

test("the message waits until its photo is ready", async ({ page }) => {
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/news");
  const photo = await phonePhoto(page);
  // Like a slow phone: each photo is read when the test says so.
  await page.evaluate(() => {
    const read = window.createImageBitmap.bind(window) as (file: Blob) => Promise<ImageBitmap>;
    const waiting: (() => void)[] = [];
    Object.assign(window, {
      createImageBitmap: async (file: Blob) => {
        await new Promise<void>((resolve) => waiting.push(resolve));
        return read(file);
      },
      readPhoto: (index: number) => waiting[index]!(),
    });
  });
  const readPhoto = (index: number) =>
    page.evaluate((i) => (window as unknown as { readPhoto(i: number): void }).readPhoto(i), index);
  const next = page.getByRole("button", { name: "Ver vista previa" });
  const chosen = page.getByRole("img", { name: "La foto que elegiste" });

  await page.getByLabel("Elegir una foto").setInputFiles(photo);
  await expect(page.getByText("Preparando la foto…")).toBeVisible();
  await expect(next).toBeDisabled();
  // Only the last one that the admin chose counts, even if the first one takes longer.
  const broken = { name: "a.jpg", mimeType: "image/jpeg", buffer: Buffer.from("broken") };
  await page.getByLabel("Elegir una foto").setInputFiles(broken);
  await readPhoto(1);
  await expect(page.getByText("No pudimos leer la foto.")).toBeVisible();
  await expect(next).toBeEnabled();
  await readPhoto(0);
  await page.waitForTimeout(500);
  await expect(chosen).toHaveCount(0);

  await page.getByLabel("Elegir una foto").setInputFiles(photo);
  await expect(page.getByText("No pudimos leer la foto.")).toHaveCount(0);
  await readPhoto(2);
  await expect(chosen).toBeVisible();
  await expect(page.getByText("Preparando la foto…")).toHaveCount(0);
  await expect(next).toBeEnabled();

  // The problem of a file goes away with the photo.
  const pdf = { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") };
  await page.getByLabel("Cambiar la foto").setInputFiles(pdf);
  await expect(page.getByText("El archivo no es una imagen.")).toBeVisible();
  await page.getByRole("button", { name: "Quitar la foto" }).click();
  await expect(chosen).toHaveCount(0);
  await expect(page.getByText("El archivo no es una imagen.")).toHaveCount(0);
});

test("a message that the email service refuses can continue later", async ({ page }) => {
  const reader = await createReader();
  const subject = `Límite ${randomUUID().slice(0, 8)}`;
  await limitEmails(subject, true);
  const received = async () =>
    (await inbox(reader)).filter((email) => email.subject === subject).length;
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/news");
  await preview(page, subject, "Hola");
  await send(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Enviado a 0" })).toContainText(
    "Falta enviarlo a",
  );
  expect(await received()).toBe(0);
  const resume = page.getByRole("button", { name: `Seguir enviando: ${subject}` });
  await limitEmails(subject, false);
  await resume.click();
  await expect(resume).toHaveCount(0);
  expect(await received()).toBe(1);
});

test("the birthday email goes once, only with the secret of the server", async ({ request }) => {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format();
  const reader = await createReader({ birth_date: `2000${today.slice(4)}` });
  const start = (secret: string) =>
    request.get("/api/cron/birthday", { headers: { Authorization: `Bearer ${secret}` } });
  expect((await start("wrong")).status()).toBe(401);
  expect((await request.get("/api/cron/birthday")).status()).toBe(401);
  expect((await start("test")).status()).toBe(200);
  await expect.poll(async () => (await inbox(reader)).length).toBe(1);
  expect((await start("test")).status()).toBe(200);
  const emails = await inbox(reader);
  expect(emails).toHaveLength(1);
  expect(emails[0]!.subject).toBe("¡Feliz cumpleaños, Ana!");
  expect(emails[0]!.html).toContain("/unsubscribe?token=");
});

test("a customer cannot open the news page", async ({ page }) => {
  await loginAsCustomer(page, await createAccount());
  await page.goto("/admin/news");
  await expect(page).toHaveURL(/\/profile$/);
});
