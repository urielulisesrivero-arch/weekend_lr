import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, newPerson, readCode, submitCode } from "./accounts";

// The server of this port checks that a person sends the forms.
test.use({ baseURL: "http://127.0.0.1:3101" });

const SCRIPT = "https://challenges.cloudflare.com/**";

/** Stands in for the script of Cloudflare, which gives a different answer each time. */
async function answerAs(page: Page, who: "person" | "robot") {
  await page.route(SCRIPT, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.turnstile = {
        render: (box, options) => {
          setTimeout(() => options.callback("${who}-" + crypto.randomUUID()), 50);
          return "id";
        },
        remove: () => {},
      };`,
    }),
  );
}

test("a person signs in after a mistake, with one check for each try", async ({ page }) => {
  const person = await createAccount();
  await answerAs(page, "person");
  await page.goto("/login");
  const button = page.getByRole("button", { name: "Iniciar sesión" });
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Contraseña").fill("otra-contraseña");
  await button.click();
  await expect(page.getByText("El correo o la contraseña no son correctos.")).toBeVisible();
  await page.getByLabel("Contraseña").fill(person.password);
  await button.click();
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("a person registers, and asks for another code", async ({ page }) => {
  const person = newPerson();
  await answerAs(page, "person");
  await page.goto("/register");
  await page.getByLabel("Nombre y apellido completos").fill(person.fullName);
  await page.getByLabel("Teléfono (con código de área)").fill(person.phone);
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Fecha de nacimiento").fill(person.birthDate);
  await page.getByLabel("Contraseña (mínimo 8 caracteres)").fill(person.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await page.getByRole("button", { name: "Sí, es correcto" }).click();
  const first = await readCode(person);
  // The local Supabase asks to wait one second between emails.
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "Enviar otro código" }).click();
  await expect(page.getByText("te enviamos otro código")).toBeVisible();
  await submitCode(page, await readCode(person, first));
  await expect(page.getByRole("heading", { name: "Mi perfil" })).toBeVisible();
});

test("a robot cannot sign in or ask for codes", async ({ page }) => {
  const person = await createAccount();
  await answerAs(page, "robot");
  const refused = page.getByRole("alert").filter({ hasText: "comprobar que eres una persona" });
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByLabel("Contraseña").fill(person.password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(refused).toBeVisible();
  await page.goto("/recover");
  await page.getByLabel("Correo electrónico").fill(person.email);
  await page.getByRole("button", { name: "Enviar el código" }).click();
  await expect(refused).toBeVisible();
  await expect(page.getByLabel("Código de 6 números")).toBeHidden();
});

test("the page says what to do when the check does not load", async ({ page }) => {
  await page.route(SCRIPT, (route) => route.abort());
  await page.goto("/login");
  await expect(page.getByText("Si usas un bloqueador de anuncios")).toBeVisible();
  await expect(page.getByRole("button", { name: "Iniciar sesión" })).toBeDisabled();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("the privacy page names Cloudflare only when it checks the forms", async ({ page }) => {
  const cloudflare = page.getByText("Cloudflare:");
  await page.goto("/privacy");
  await expect(cloudflare).toBeVisible();
  await page.goto("http://127.0.0.1:3100/privacy");
  await expect(page.getByText("Supabase:")).toBeVisible();
  await expect(cloudflare).toHaveCount(0);
});
