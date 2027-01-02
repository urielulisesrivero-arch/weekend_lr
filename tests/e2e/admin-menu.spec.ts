import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { shopToday } from "../../src/features/schedule/domain/closed-date";
import { formatDay } from "../../src/features/schedule/domain/opening-day";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";
import { openAdminSection } from "./admin-section";

test("an admin starts in the pending bookings", async ({ page }) => {
  await loginAsAdmin(page, await createAccount("admin"));
  await expect(page).toHaveURL(/\/admin\/bookings$/);
  await expect(page.getByRole("link", { name: "Pendientes" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/bookings$/);
  // The numbers of the menu do not make every address valid.
  expect((await page.goto("/admin/missing"))?.status()).toBe(404);
});

/** The number next to a link of the menu, which is not there when nothing waits. */
async function readCount(page: Page, label: string) {
  const link = page
    .getByRole("navigation", { name: "Panel de admin" })
    .getByRole("link", { name: new RegExp(`^${label}( \\d+ sin responder)?$`) });
  return Number(/\d+/.exec(await link.innerText())?.[0] ?? 0);
}

test("the menu counts what waits for an answer", async ({ page }) => {
  const customer = await createAccount();
  const supabase = serviceClient();
  const find = async (table: string, column: string, value: string) => {
    const { data, error } = await supabase.from(table).select("id").eq(column, value).single();
    if (error) throw error;
    return data.id as string;
  };
  const customer_id = await find("profiles", "email", customer.email);
  const service_id = await find("services", "name", "Corte");
  const book = async (amount: number) => {
    const added = await supabase.from("bookings").insert(
      Array.from({ length: amount }, () => ({
        customer_id,
        service_id,
        // A customer cannot add this many pending bookings, so they change later.
        status: "confirmed",
        // The last ones, so they do not move the bookings of other tests to another page.
        booking_date: "2031-01-15",
        price_cents: 1500000,
        points: 100,
        receipt_path: `${customer_id}/${randomUUID()}.pdf`,
      })),
    );
    expect(added.error).toBeNull();
    const { error } = await supabase
      .from("bookings")
      .update({ status: "pending" })
      .eq("customer_id", customer_id);
    expect(error).toBeNull();
  };
  // Not active, so the customers of other tests do not see it.
  const mission = await supabase
    .from("missions")
    .insert({
      name: `Reseña ${randomUUID().slice(0, 8)}`,
      points: 50,
      period: "once",
      active: false,
    })
    .select("id")
    .single();
  if (mission.error) throw mission.error;
  const request = await supabase.from("mission_requests").insert({
    mission_id: mission.data.id,
    customer_id,
    period_start: "2026-01-01",
    period: "once",
    points: 50,
    counts_from: "2026-01-01",
  });
  expect(request.error).toBeNull();
  await book(1);

  await loginAsAdmin(page, await createAccount("admin"));
  const before = await readCount(page, "Turnos");
  expect(await readCount(page, "Misiones")).toBeGreaterThan(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Opening another page counts again. Other tests add and answer a few at the same time.
  await book(40);
  await page.getByRole("link", { name: /^Misiones/ }).click();
  await expect.poll(() => readCount(page, "Turnos")).toBeGreaterThan(before + 20);

  // So does answering.
  const { error } = await supabase.from("bookings").delete().eq("customer_id", customer_id);
  expect(error).toBeNull();
  await page
    .getByRole("listitem")
    .filter({ hasText: customer.fullName })
    .getByRole("button", { name: "Rechazar" })
    .click();
  await expect.poll(() => readCount(page, "Turnos")).toBeLessThan(before + 20);
});

const SECTIONS = [
  ["Servicios", "/admin/services"],
  ["Barberos", "/admin/barbers"],
  ["Beneficios", "/admin/points"],
  ["Días y horarios", "/admin/schedule"],
  ["Usuarios", "/admin/users"],
  ["Novedades", "/admin/news"],
  ["Fotos", "/admin/photos"],
  ["Estadísticas", "/admin/statistics"],
  ["Cambios", "/admin/changes"],
  ["Pagos y contacto", "/admin/settings"],
  ["Mi perfil", "/profile"],
] as const;

test("on a phone, every section is at most two taps away", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await loginAsAdmin(page, await createAccount("admin"));
  const menu = page.getByRole("navigation", { name: "Panel de admin" });
  const more = menu.getByRole("button", { name: "Más" });
  for (const [name, path] of SECTIONS) {
    await page.goto("/admin/schedule");
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    for (const daily of [/^Turnos/, /^Misiones/, "Códigos"]) {
      await expect(menu.getByRole("link", { name: daily })).toBeInViewport({
        ratio: 1,
      });
    }
    await expect(menu.getByRole("link", { name })).toBeHidden();
    await more.click();
    await expect(menu.getByRole("link", { name })).toBeInViewport({ ratio: 1 });
    await menu.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    // It does not cover the page that the admin chose.
    await expect(page.getByRole("link", { name: "Estadísticas" })).toBeHidden();
  }
});

test("on a phone, the menu shows the open section and works with the keyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await loginAsAdmin(page, await createAccount("admin"));
  const menu = page.getByRole("navigation", { name: "Panel de admin" });
  const current = menu.locator('[aria-current="page"]:visible');
  await expect(current).toHaveText(/^Turnos/);

  await page.goto("/admin/users");
  const more = menu.getByRole("button", { name: "Más" });
  await expect(more).toHaveAccessibleName("Más, sección abierta: Usuarios");
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(current).toHaveText("Usuarios");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link", { name: "Servicios" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu.getByRole("link", { name: "Servicios" })).toBeHidden();
  await expect(more).toBeFocused();
  // Going back changes the page without a click on the menu.
  await more.click();
  await menu.getByRole("link", { name: "Servicios" }).click();
  await expect(page).toHaveURL(/services$/);
  await more.click();
  await page.goBack();
  await expect(page).toHaveURL(/users$/);
  await expect(menu.getByRole("link", { name: "Servicios" })).toBeHidden();
  // Choosing the section that is already open closes the menu too.
  await more.click();
  await menu.getByRole("link", { name: "Usuarios" }).click();
  await expect(current).toBeHidden();
});

for (const width of [768, 1280]) {
  test(`every section is in view at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await loginAsAdmin(page, await createAccount("admin"));
    const menu = page.getByRole("navigation", { name: "Panel de admin" });
    await expect(menu.getByRole("button")).toHaveCount(0);
    await expect(menu.getByRole("link")).toHaveCount(14);
    for (const link of await menu.getByRole("link").all()) {
      await expect(link).toBeInViewport({ ratio: 1 });
    }
  });
}

test("on a phone that cannot open the rest of the menu, all of it is in view", async ({ page }) => {
  // Safari 16 and Chrome 113 do not have popovers, in the scripts nor in the styles.
  await page.addInitScript(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
  });
  await page.route(/\.css/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll(":popover-open", ":not-supported");
    await route.fulfill({ response, body });
  });
  await page.setViewportSize({ width: 360, height: 640 });
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  const menu = page.getByRole("navigation", { name: "Panel de admin" });
  await expect(menu.getByRole("link")).toHaveCount(14);
  await expect(menu.getByRole("button", { name: "Más" })).toBeHidden();
  for (const link of await menu.getByRole("link").all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
  }
  await menu.getByRole("link", { name: "Usuarios" }).click();
  await expect(page.getByRole("heading", { name: "Usuarios registrados" })).toBeVisible();
});

test("the top of the panel finds a customer and opens the site", async ({ page }) => {
  const customer = await createAccount();
  await page.setViewportSize({ width: 1280, height: 800 });
  await loginAsAdmin(page, await createAccount("admin"));
  await expect(page.getByText("Panel de admin", { exact: true })).toBeVisible();
  const search = page.getByLabel("Encontrar un cliente");
  await search.fill(customer.email);
  await search.press("Enter");
  await expect(page).toHaveURL(/\/admin\/users\?search=/);
  await expect(page.getByRole("cell", { name: customer.fullName, exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // Leaving the results empties it.
  await openAdminSection(page, "Servicios");
  await expect(search).toHaveValue("");

  // A phone only has space for the links.
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(search).toBeHidden();
  const site = page.getByRole("link", { name: "Ver el sitio" });
  await expect(page.getByRole("link", { name: "Hola, Ana" })).toBeInViewport({ ratio: 1 });
  await site.click();
  await expect(page).toHaveURL(/\/$/);
});

test("the summary counts the bookings of today that its list shows", async ({ page }) => {
  const supabase = serviceClient();
  const customer = await createAccount();
  const waiting = await createAccount();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  for (const [person, status] of [
    [customer, "confirmed"],
    // Nobody checked the receipt of this one, so it is not expected yet.
    [waiting, "pending"],
  ] as const) {
    const profile = await supabase.from("profiles").select("id").eq("email", person.email).single();
    const { error } = await supabase.from("bookings").insert({
      customer_id: profile.data!.id,
      service_id: service.data!.id,
      booking_date: shopToday(),
      status,
      price_cents: 1500000,
      points: 100,
      receipt_path: `${profile.data!.id}/${randomUUID()}.pdf`,
    });
    expect(error).toBeNull();
  }
  await loginAsAdmin(page, await createAccount("admin"));
  const summary = page.getByRole("list", { name: "Resumen" });
  await expect(summary.getByRole("link")).toHaveCount(4);
  await expect(summary.getByRole("link", { name: "vendido este mes" })).not.toHaveText(/\$0 /);
  const today = summary.getByRole("link", { name: /^[1-9]\d* turnos? para hoy$/ });
  await today.click();
  const item = page.locator(".tickets > li");
  await expect(item.filter({ hasText: customer.fullName })).toBeVisible();
  await expect(item.filter({ hasText: waiting.fullName })).toHaveCount(0);
  // Other tests add and answer some at the same time.
  await expect(async () => {
    await page.reload();
    const shown = item.filter({
      has: page.getByText(`${formatDay(shopToday())}:`, { exact: true }),
    });
    expect(await shown.count()).toBe(Number.parseInt(await today.innerText()));
  }).toPass();
});

test("a long name leaves space for the rest of the top of the panel", async ({ page }) => {
  const admin = await createAccount("admin");
  const { error } = await serviceClient()
    .from("profiles")
    .update({ full_name: "Maximilianoalejandro Fernández" })
    .eq("email", admin.email);
  expect(error).toBeNull();
  await loginAsAdmin(page, admin);
  const bar = page.locator(".panel-bar");
  for (const width of [1120, 1250, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const boxes = [];
    for (const part of await bar.locator("> *:visible").all())
      boxes.push((await part.boundingBox())!);
    expect(boxes).toHaveLength(width < 1248 ? 2 : 3);
    boxes.reduce((left, right) => {
      expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
      return right;
    });
    expect((await page.getByLabel("Cambiar entre modo").boundingBox())!.x).toBeGreaterThanOrEqual(
      boxes.at(-1)!.x + boxes.at(-1)!.width,
    );
  }
});
