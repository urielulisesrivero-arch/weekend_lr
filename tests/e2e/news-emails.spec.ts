import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  createAccount,
  loginAsAdmin,
  loginAsCustomer,
  serviceClient,
  type Person,
} from "./accounts";

type Email = { to: string; subject: string; html: string };

async function inbox(person: Person): Promise<Email[]> {
  const url = `http://127.0.0.1:3199/?to=${encodeURIComponent(person.email)}`;
  return (await fetch(url)).json() as Promise<Email[]>;
}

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
  await page.getByRole("link", { name: "Novedades" }).click();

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

test("a message that the email service refuses can continue later", async ({ page }) => {
  const reader = await createReader();
  const subject = `Límite ${randomUUID().slice(0, 8)}`;
  const limit = (method: "PUT" | "DELETE") =>
    fetch(`http://127.0.0.1:3199/?limit=${encodeURIComponent(subject)}`, { method });
  await limit("PUT");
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
  await limit("DELETE");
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
