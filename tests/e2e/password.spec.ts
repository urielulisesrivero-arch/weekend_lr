import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { newPerson } from "./accounts";

for (const path of ["/login", "/register", "/recover"]) {
  test(`a person can see the password that they write in ${path}`, async ({ page }) => {
    await page.goto(path);
    if (path === "/recover") {
      await page.getByLabel("Correo electrónico").fill(newPerson().email);
      await page.getByRole("button", { name: /código/ }).click();
    }
    const password = page.getByLabel(/^Contraseña/);
    const show = page.getByRole("button", { name: "Mostrar la contraseña" });
    const hide = page.getByRole("button", { name: "Ocultar la contraseña" });
    const notice = page.locator("[aria-live]");
    await password.fill("Una clave 1");
    await expect(password).toHaveAttribute("type", "password");
    const autocomplete = path === "/login" ? "current-password" : "new-password";
    await expect(password).toHaveAttribute("autocomplete", autocomplete);

    await show.click();
    await expect(password).toHaveAttribute("type", "text");
    await expect(password).toHaveValue("Una clave 1");
    // The password manager of the browser still knows what it is.
    await expect(password).toHaveAttribute("autocomplete", autocomplete);
    await expect(notice.getByText("La contraseña está visible.")).toBeAttached();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    await hide.click();
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveValue("Una clave 1");
    await expect(notice.getByText("La contraseña está oculta.")).toBeAttached();

    // Sending the form hides it, also when the answer is an error.
    await show.click();
    await password.evaluate((input: HTMLInputElement) => {
      input.form!.noValidate = true;
      input.form!.requestSubmit();
    });
    await expect(password).toHaveAttribute("type", "password");
    await expect(page.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible();
    await expect(show).toBeVisible();
  });
}
