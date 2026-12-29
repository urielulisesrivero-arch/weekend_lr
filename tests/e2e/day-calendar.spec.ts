import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsCustomer, serviceClient } from "./accounts";
import { calendar, openDays } from "./calendar";

test("the calendar works with the keyboard, on a narrow phone, and marks the days", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const customer = await createAccount();
  // A birthday in ten days. The year 2000 has a February 29, so every date exists in it.
  const birthday = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(5, 10);
  const { error } = await serviceClient()
    .from("profiles")
    .update({ birth_date: `2000-${birthday}` })
    .eq("email", customer.email);
  if (error) throw error;
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");

  const days = calendar(page);
  await expect(days.getByRole("radio", { name: /puntos dobles/ }).first()).toBeEnabled();
  for (const day of await days.getByRole("radio", { name: /puntos dobles/ }).all()) {
    await expect(day).toHaveAccessibleName(/^Jueves/);
  }
  await expect(days.getByRole("radio", { name: /50% por tu cumpleaños/ })).toHaveCount(3);
  await expect(days).toContainText("x2: sumas el doble de puntos.");
  await expect(days).toContainText("50%: puedes usar tu descuento de cumpleaños.");

  // The arrows go through the open days, and skip the closed ones.
  await openDays(page).first().focus();
  await page.keyboard.press("Space");
  await expect(openDays(page).first()).toBeChecked();
  await expect(page.getByText("Ese día atendemos")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(openDays(page).nth(1)).toBeChecked();
  await expect(openDays(page).nth(1)).toBeFocused();

  const sizes = await days
    .locator("label")
    .evaluateAll((labels) =>
      labels.map((label) => [label.clientWidth, label.scrollWidth, label.clientHeight] as const),
    );
  for (const [width, content, height] of sizes) {
    expect(content).toBeLessThanOrEqual(width);
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(40);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
