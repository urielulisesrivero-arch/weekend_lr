import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";

test("every page has its own title", async ({ page }) => {
  // It goes through many pages.
  test.slow();
  await page.goto("/");
  await expect(page).toHaveTitle("Weekend Clothing and Barber");
  const titles = new Set<string>();
  const check = async (paths: string[]) => {
    for (const path of paths) {
      await page.goto(path);
      const heading = await page.getByRole("heading", { level: 1 }).innerText();
      await expect(page, path).toHaveTitle(`${heading} - Weekend`);
      titles.add(heading);
    }
  };
  const open = ["/login", "/register", "/privacy", "/unsubscribe", "/missing"];
  await check(open);

  await loginAsAdmin(page, await createAccount("admin"));
  const customer = ["/profile", "/bookings", "/bookings/new", "/points"];
  const admin = [
    "bookings",
    "services",
    "barbers",
    "barbers/new",
    "points",
    "missions",
    "codes",
    "schedule",
    "users",
    "news",
    "photos",
    "statistics",
    "settings",
  ].map((name) => `/admin/${name}`);
  await check([...customer, ...admin]);
  expect(titles.size).toBe(open.length + customer.length + admin.length);

  await page.getByRole("link", { name: /^Turnos/ }).click();
  await expect(page).toHaveTitle("Turnos - Weekend");
});

test("the title of an account does not show whose it is", async ({ page }) => {
  const person = await createAccount();
  const { data, error } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", person.email)
    .single();
  if (error) throw error;
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto(`/admin/users/${data.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(person.fullName);
  await expect(page).toHaveTitle("Cliente - Weekend");
});
