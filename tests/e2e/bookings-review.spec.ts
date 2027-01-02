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
import { openAdminSection } from "./admin-section";
import { chooseDay } from "./calendar";
import { inbox, limitEmails } from "./inbox";

const DAY_IN_MS = 86_400_000;

/** Books without the UI, because the shop may be closed on the day that the test needs. */
async function createBooking(
  person: Person,
  daysFromToday = 0,
  content = `%PDF-1.4 ${randomUUID()}`,
) {
  const supabase = serviceClient();
  const customer = await supabase.from("profiles").select("id").eq("email", person.email).single();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  if (customer.error ?? service.error) throw customer.error ?? service.error;
  const receipt_path = `${customer.data.id}/${randomUUID()}.pdf`;
  const upload = await supabase.storage
    .from("receipts")
    .upload(receipt_path, Buffer.from(content), { contentType: "application/pdf" });
  if (upload.error) throw upload.error;
  const booking = await supabase
    .from("bookings")
    .insert({
      customer_id: customer.data.id,
      service_id: service.data.id,
      booking_date: new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
      }).format(Date.now() + daysFromToday * DAY_IN_MS),
      price_cents: 1500000,
      points: 100,
      receipt_path,
    })
    .select("id, customer_id")
    .single();
  if (booking.error) throw booking.error;
  return booking.data;
}

/** Without the ones about a closed day, because the test of the schedule may close today. */
const answers = async (person: Person) =>
  (await inbox(person)).filter(({ subject }) => !subject.endsWith("vamos a estar cerrados"));

async function points(customerId: string) {
  const { data, error } = await serviceClient()
    .from("points_balances")
    .select("points")
    .eq("customer_id", customerId)
    .maybeSingle();
  if (error) throw error;
  return data?.points ?? 0;
}

/** By its title, because a repeated receipt also names the customers of other bookings. */
const item = (page: Page, person: Person) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: person.fullName }) });

async function openList(page: Page, name: string) {
  const link = page.getByRole("navigation", { name: "Qué turnos ver" }).getByRole("link", { name });
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
}

/** Presses the button of a change that asks first, and accepts the warning. */
async function changeWithWarning(page: Page, person: Person, label: string, warning: string) {
  await item(page, person)
    .getByRole("button", { name: `${label}: ` })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(person.fullName);
  await expect(dialog).toContainText(warning);
  await dialog.getByRole("button", { name: "Sí, continuar" }).click();
}

test("an admin opens the receipt and confirms, and the customer gets the points", async ({
  page,
  browser,
}) => {
  const customer = await createAccount();
  const content = "%PDF-1.4 test";
  const booking = await createBooking(customer, 0, content);
  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Turnos");
  await expect(item(page, customer)).toContainText(`${customer.fullName} $15.000`);

  const link = item(page, customer).getByRole("link", { name: "Ver comprobante" });
  const receipt = await page.request.get((await link.getAttribute("href"))!);
  expect(receipt.headers()["content-type"]).toContain("application/pdf");
  expect(await receipt.text()).toBe(content);

  expect(await points(booking.customer_id)).toBe(0);
  await item(page, customer).getByRole("button", { name: "Confirmar: " }).click();
  await expect(page.getByText("Confirmamos el turno")).toBeVisible();
  await expect(item(page, customer)).toHaveCount(0);
  expect(await points(booking.customer_id)).toBe(100);
  await openList(page, "Próximos");
  await expect(item(page, customer)).toContainText("Confirmado");

  const context = await browser.newContext();
  const customerPage = await context.newPage();
  await loginAsCustomer(customerPage, customer);
  await customerPage.goto("/bookings");
  await expect(customerPage.getByRole("listitem")).toContainText("Confirmado");
  // Only the admin panel opens receipts.
  await customerPage.goto(`/admin/bookings/${booking.id}/receipt`);
  await expect(customerPage).toHaveURL(/\/profile$/);
  await context.close();
});

test("an admin rejects a booking after reading the warning", async ({ page }) => {
  const customer = await createAccount();
  const booking = await createBooking(customer);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");

  await item(page, customer).getByRole("button", { name: "Rechazar: " }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Volver" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(item(page, customer)).toContainText("Pendiente");

  // The reason is required.
  await changeWithWarning(page, customer, "Rechazar", "Se devuelven los canjeados");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("El comprobante no se lee.").check();
  await dialog.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Rechazamos el turno.")).toBeVisible();
  await openList(page, "Historial");
  await expect(item(page, customer)).toContainText("Rechazado");
  await expect(item(page, customer)).toContainText("Motivo: El comprobante no se lee.");
  await expect(item(page, customer).getByRole("button")).toHaveCount(0);
  expect(await points(booking.customer_id)).toBe(0);
});

test("an admin writes to a customer on WhatsApp from the panel", async ({ page }) => {
  const customer = await createAccount();
  const booking = await createBooking(customer);
  await loginAsAdmin(page, await createAccount("admin"));
  const phone = page.getByRole("link", { name: `escribir a ${customer.fullName}` });
  const chat = "https://wa.me/5491123456789";

  // The message names the booking.
  await page.goto("/admin/bookings");
  await expect(phone).toHaveText("+5491123456789");
  const url = new URL((await phone.getAttribute("href"))!);
  expect(url.origin + url.pathname).toBe(chat);
  expect(url.searchParams.get("text")).toMatch(
    /^Hola, te escribimos de Weekend por tu turno del [a-záé]+ [0-9/]{10} \(Corte\)\.$/,
  );

  for (const path of [
    `/admin/users?search=${customer.email}`,
    `/admin/users/${booking.customer_id}`,
  ]) {
    await page.goto(path);
    await expect(phone).toHaveAttribute("href", chat);
  }
});

test("a customer reads the reason that the admin wrote", async ({ page }) => {
  const customer = await createAccount();
  await createBooking(customer);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await item(page, customer).getByRole("button", { name: "Rechazar: " }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Otro motivo").check();
  const reason = dialog.getByLabel("Escribe el motivo");
  const submit = dialog.getByRole("button", { name: "Sí, continuar" });

  // Only spaces are not a reason, and the booking does not change.
  await reason.fill("   ");
  await submit.click();
  await expect(page.getByText("Elige o escribe el motivo del rechazo.")).toBeVisible();
  await expect(item(page, customer)).toContainText("Pendiente");

  await item(page, customer).getByRole("button", { name: "Rechazar: " }).click();
  await expect(dialog.getByLabel("Otro motivo")).toBeChecked();
  await expect(reason).toHaveValue("   ");
  const link = `https://example.com/${"a".repeat(200)}`;
  await reason.fill(`Ese día no abrimos. Elige otro. ${link}`);
  await submit.click();
  await expect(page.getByText("Rechazamos el turno.")).toBeVisible();

  await page.context().clearCookies();
  await loginAsCustomer(page, customer);
  await page.goto("/bookings");
  await expect(page.getByRole("listitem")).toContainText("Motivo: Ese día no abrimos. Elige otro.");
  // A long word does not make the page wider than the screen.
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("a booking rejected before reasons existed is shown without one", async ({ page }) => {
  const customer = await createAccount();
  const { id } = await createBooking(customer);
  const { error } = await serviceClient()
    .from("bookings")
    .update({ status: "rejected" })
    .eq("id", id);
  if (error) throw error;
  await loginAsCustomer(page, customer);
  await page.goto("/bookings");
  await expect(page.getByRole("listitem")).toContainText("Rechazado");
  await expect(page.getByRole("listitem")).not.toContainText("Motivo");
});

for (const { label, status, warning, done } of [
  {
    label: "Cancelar",
    status: "Cancelado El pago quedó a favor del cliente.",
    warning: "queda a favor del cliente",
    done: "Cancelamos el turno.",
  },
  {
    label: "No vino",
    status: "El cliente no vino El pago quedó a favor del cliente.",
    warning: "queda a favor del cliente",
    done: "Marcamos que el cliente no vino.",
  },
]) {
  test(`an admin changes a confirmed booking to "${label}", and its points are removed`, async ({
    page,
  }) => {
    const customer = await createAccount();
    const booking = await createBooking(customer);
    await loginAsAdmin(page, await createAccount("admin"));
    await page.goto("/admin/bookings");
    await item(page, customer).getByRole("button", { name: "Confirmar: " }).click();
    await expect(item(page, customer)).toHaveCount(0);
    expect(await points(booking.customer_id)).toBe(100);

    await openList(page, "Próximos");
    await changeWithWarning(page, customer, label, warning);
    await expect(page.getByText(done)).toBeVisible();
    expect(await points(booking.customer_id)).toBe(0);
    await openList(page, "Historial");
    await expect(item(page, customer)).toContainText(status);
  });
}

test("a pending booking can be cancelled, without a payment in favor", async ({ page }) => {
  const customer = await createAccount();
  await createBooking(customer);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await changeWithWarning(page, customer, "Cancelar", "Si el pago ya estaba confirmado");
  await expect(page.getByText("Cancelamos el turno.")).toBeVisible();
  await openList(page, "Historial");
  await expect(item(page, customer)).toContainText("Cancelado");
  await expect(item(page, customer)).not.toContainText("a favor");
});

test("an admin is told when another admin changed the booking first", async ({ page }) => {
  const customer = await createAccount();
  const { id } = await createBooking(customer);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await expect(item(page, customer)).toBeVisible();
  const { error } = await serviceClient()
    .from("bookings")
    .update({ status: "rejected" })
    .eq("id", id);
  expect(error).toBeNull();
  await item(page, customer).getByRole("button", { name: "Confirmar: " }).click();
  await expect(page.getByText("Este turno ya había cambiado")).toBeVisible();
  await expect(item(page, customer)).toHaveCount(0);
});

test("a customer who did not come can only be marked from the day of the booking", async ({
  page,
}) => {
  const customer = await createAccount();
  await createBooking(customer, 1);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await item(page, customer).getByRole("button", { name: "Confirmar: " }).click();
  await expect(item(page, customer)).toHaveCount(0);
  await openList(page, "Próximos");
  await expect(item(page, customer).getByRole("button", { name: "Cancelar: " })).toBeVisible();
  await expect(item(page, customer).getByRole("button", { name: "No vino: " })).toHaveCount(0);
});

for (const { confirmed, status, warning } of [
  {
    confirmed: true,
    status: "El pago quedó a tu favor.",
    warning: "el pago queda a tu favor",
  },
  { confirmed: false, status: "Cancelado", warning: "ni queda a tu favor" },
]) {
  test(`a customer cancels a ${confirmed ? "confirmed" : "pending"} booking`, async ({ page }) => {
    const customer = await createAccount();
    const booking = await createBooking(customer, 2);
    if (confirmed) {
      await loginAsAdmin(page, await createAccount("admin"));
      await page.goto("/admin/bookings");
      await item(page, customer).getByRole("button", { name: "Confirmar: " }).click();
      await expect(item(page, customer)).toHaveCount(0);
      await page.context().clearCookies();
    }
    await loginAsCustomer(page, customer);
    await page.goto("/bookings");
    const row = page.getByRole("listitem");
    await row.getByRole("button", { name: "Cancelar turno: Corte" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(warning);
    // The warning is in the middle of the screen, not against an edge.
    const box = (await dialog.boundingBox())!;
    const { width, height } = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(10);
    expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(10);
    await dialog.getByRole("button", { name: "Volver" }).click();
    await expect(row).not.toContainText("Cancelado");

    await row.getByRole("button", { name: "Cancelar turno: Corte" }).click();
    await dialog.getByRole("button", { name: "Sí, continuar" }).click();
    await expect(page.getByRole("status")).toContainText("Cancelamos tu turno.");
    await expect(row).toContainText(status);
    if (!confirmed) await expect(row).not.toContainText("a tu favor");
    await expect(row.getByRole("button")).toHaveCount(0);
    expect(await points(booking.customer_id)).toBe(0);
  });
}

test("a customer is asked to write to cancel on the same day", async ({ page }) => {
  const customer = await createAccount();
  await createBooking(customer);
  await loginAsCustomer(page, customer);
  await page.goto("/bookings");
  await expect(page.getByRole("listitem")).toContainText(
    "Es hoy y todavía no lo confirmamos. Escríbenos antes de venir, o si quieres cancelarlo.",
  );
  await expect(page.getByRole("button", { name: "Cancelar turno: Corte" })).toHaveCount(0);
});

test("a customer sees the bookings to come first, with the hours of each day", async ({
  page,
}, testInfo) => {
  const customer = await createAccount();
  // After the days that customers can book, so other tests do not choose them.
  const first = testInfo.project.name === "phone" ? 50 : 60;
  const day = (daysFromToday: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(
      Date.now() + daysFromToday * DAY_IN_MS,
    );
  const shown = (daysFromToday: number) => day(daysFromToday).split("-").reverse().join("/");
  await createBooking(customer, first + 1);
  await createBooking(customer, -3);
  const cancelled = await createBooking(customer, first + 2);
  await createBooking(customer, first);
  const supabase = serviceClient();
  const results = await Promise.all([
    supabase.from("bookings").update({ status: "cancelled" }).eq("id", cancelled.id),
    supabase.from("special_dates").upsert({
      special_on: day(first),
      first_opens: "09:05",
      first_closes: "12:55",
      second_opens: "17:05",
      second_closes: "21:55",
    }),
    supabase.from("closed_dates").upsert({ closed_on: day(first + 1), reason: "Feriado" }),
  ]);
  for (const { error } of results) expect(error).toBeNull();

  await loginAsCustomer(page, customer);
  await page.goto("/bookings");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Próximos",
    "Anteriores y cancelados",
  ]);
  const bookings = page.getByRole("listitem");
  await expect(bookings).toContainText([
    shown(first),
    shown(first + 1),
    shown(first + 2),
    shown(-3),
  ]);
  await expect(bookings.nth(0)).toContainText(
    "Atendemos de 09:05 a 12:55 y de 17:05 a 21:55 Oncativo 2417, esquina Paso de la Patria",
  );
  await expect(bookings.nth(1)).toContainText("Ese día ahora está cerrado.");
  await expect(bookings.nth(3)).not.toContainText("Ese día ahora");

  for (const next of [first, first + 1]) {
    await page.getByRole("button", { name: shown(next) }).click();
    await page.getByRole("button", { name: "Sí, continuar" }).click();
    await expect(page.getByRole("button", { name: shown(next) })).toHaveCount(0);
  }
  await expect(page.getByText("Cancelamos tu turno.")).toBeVisible();
  await expect(page.getByText("No tienes próximos turnos.")).toBeVisible();
  await page.locator("p").getByRole("link", { name: "Reservar un turno" }).click();
  await expect(page).toHaveURL(/\/bookings\/new$/);
});

test("a customer gets one email for each change of their booking", async ({ page }) => {
  // It does not accept news, because these emails are about its own booking.
  const customer = await createAccount();
  await createBooking(customer, 1);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  // Another admin has the same list open.
  const second = await page.context().newPage();
  await second.goto("/admin/bookings");

  await item(page, customer).getByRole("button", { name: "Confirmar: " }).click();
  await expect(page.getByText("Le avisamos por correo.")).toBeVisible();
  await item(second, customer).getByRole("button", { name: "Confirmar: " }).click();
  await expect(second.getByText("Este turno ya había cambiado")).toBeVisible();
  const [confirmed, ...others] = await answers(customer);
  expect(others).toEqual([]);
  expect(confirmed!.from).toBe("turnos@example.com");
  expect(confirmed!.subject).toMatch(/^Tu turno del .+ fue confirmado$/);
  expect(confirmed!.html).toContain("Te esperamos en Oncativo 2417");

  await openList(page, "Próximos");
  await changeWithWarning(page, customer, "Cancelar", "queda a favor del cliente");
  await expect(page.getByText("Cancelamos el turno. Le avisamos por correo.")).toBeVisible();
  const emails = await answers(customer);
  expect(emails).toHaveLength(2);
  expect(emails[1]!.subject).toMatch(/fue cancelado$/);
  expect(emails[1]!.html).toContain("El pago quedó a tu favor.");
});

test("the email about a rejection has its reason", async ({ page }) => {
  const customer = await createAccount();
  await createBooking(customer);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await item(page, customer).getByRole("button", { name: "Rechazar: " }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("No llegó el dinero.").check();
  await dialog.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Rechazamos el turno. Le avisamos por correo.")).toBeVisible();
  const emails = await answers(customer);
  expect(emails).toHaveLength(1);
  expect(emails[0]!.subject).toMatch(/fue rechazado$/);
  expect(emails[0]!.html).toContain("Motivo: No llegó el dinero.");
});

test("a booking changes even if its email fails, and the admin knows", async ({ page }) => {
  const customer = await createAccount();
  const booking = await createBooking(customer);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await limitEmails(customer.email, true);
  await item(page, customer).getByRole("button", { name: "Confirmar: " }).click();
  await expect(page.getByRole("status")).toContainText("avísale por WhatsApp");
  await limitEmails(customer.email, false);
  expect(await answers(customer)).toEqual([]);
  expect(await points(booking.customer_id)).toBe(100);
});

test("nobody gets an email when the customer cancels or does not come", async ({ page }) => {
  const [cancels, misses] = [await createAccount(), await createAccount()];
  await createBooking(cancels, 2);
  const missed = await createBooking(misses);
  const { error } = await serviceClient()
    .from("bookings")
    .update({ status: "confirmed" })
    .eq("id", missed.id);
  expect(error).toBeNull();
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings?view=upcoming");
  await changeWithWarning(page, misses, "No vino", "queda a favor del cliente");
  await expect(page.getByText("Marcamos que el cliente no vino.")).toBeVisible();

  await page.context().clearCookies();
  await loginAsCustomer(page, cancels);
  await page.goto("/bookings");
  await page.getByRole("button", { name: "Cancelar turno: Corte" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Cancelamos tu turno.")).toBeVisible();
  expect([...(await answers(cancels)), ...(await answers(misses))]).toEqual([]);
});

test("an admin is told before confirming that the receipt is the one of another booking", async ({
  page,
}) => {
  const [first, second, other] = [
    await createAccount(),
    await createAccount(),
    await createAccount(),
  ];
  const content = `%PDF-1.4 ${randomUUID()}`;
  // Days that passed are on the first page, however many bookings other tests left.
  await createBooking(first, -4, content);
  await createBooking(second, -3, content);
  await createBooking(other, -3);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await expect(item(page, second)).toContainText(
    `Este comprobante es el mismo archivo que se usó en otro turno: el de ${first.fullName}`,
  );
  await expect(item(page, first)).toContainText(second.fullName);
  await expect(item(page, other)).not.toContainText("Este comprobante es el mismo");
  // It is only a notice, because one transfer can pay for both.
  await item(page, second).getByRole("button", { name: "Confirmar: " }).click();
  await expect(page.getByText("Confirmamos el turno")).toBeVisible();
  await expect(item(page, first)).toContainText("(confirmado)");

  await page.context().clearCookies();
  await loginAsCustomer(page, first);
  await page.goto("/bookings");
  await expect(page.getByRole("listitem")).toContainText("Pendiente");
  await expect(page.getByRole("main")).not.toContainText(second.fullName);
  await expect(page.getByRole("main")).not.toContainText("mismo archivo");
});

test("a pending booking whose day is close or passed is highlighted, and can be resolved", async ({
  page,
}) => {
  const [late, tomorrow] = [await createAccount(), await createAccount()];
  const { id } = await createBooking(late, -2);
  await createBooking(tomorrow, 1);
  await loginAsCustomer(page, late);
  await page.goto("/bookings");
  await expect(page.getByRole("listitem")).toContainText("no llegamos a confirmarlo. Escríbenos");
  await page.context().clearCookies();

  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await expect(item(page, late)).toContainText("Su día ya pasó.");
  await expect(item(page, tomorrow)).toContainText("Es mañana.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await item(page, late).getByRole("button", { name: "Confirmar: " }).click();
  await expect(item(page, late)).toHaveCount(0);
  // Not in the history, because other tests may have filled its first page.
  const booking = await serviceClient().from("bookings").select("status").eq("id", id).single();
  expect(booking.data).toEqual({ status: "confirmed" });
});

test("an admin passes a paid booking that nobody confirmed in time to another day", async ({
  page,
}) => {
  const [late, tomorrow] = [await createAccount(), await createAccount()];
  // Not on a Thursday, which gives double points, because the booking has the ones of another day.
  const twoDaysAgo = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Buenos_Aires",
    weekday: "long",
  }).format(Date.now() - 2 * DAY_IN_MS);
  const { id, customer_id } = await createBooking(late, twoDaysAgo === "Thursday" ? -3 : -2);
  const other = await createBooking(tomorrow, 1);
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  // Until its day, the customer can change it.
  await expect(item(page, tomorrow).getByRole("link", { name: "Pasar a otro día" })).toHaveCount(0);
  await item(page, late).getByRole("link", { name: "Pasar a otro día" }).click();
  await expect(page).toHaveTitle("Pasar a otro día - Weekend");
  await expect(page.getByRole("main")).toContainText(`El turno de ${late.fullName} es del`);
  const accept = page.getByRole("button", { name: "Confirmar y pasar a ese día" });
  await expect(accept).toBeDisabled();
  // In the middle, because the tests of the schedule change the first days and the last ones.
  const day = await chooseDay(page, 8);
  await expect(page.getByText("El turno queda confirmado y suma")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await accept.click();
  await expect(page.getByRole("status")).toContainText("Pasamos el turno a otro día");
  await expect(page.getByRole("status")).toContainText("Le avisamos por correo.");
  await expect(item(page, late)).toHaveCount(0);

  const { data } = await serviceClient()
    .from("bookings")
    .select("status, booking_date, points")
    .eq("id", id)
    .single();
  const expected = new Date(day).getUTCDay() === 4 ? 200 : 100;
  expect(data).toEqual({ status: "confirmed", booking_date: day, points: expected });
  expect(await points(customer_id)).toBe(expected);
  const emails = await answers(late);
  expect(emails).toHaveLength(1);
  expect(emails[0]!.subject).toMatch(/^Tu turno pasó al /);

  await page.goto(`/admin/bookings/${other.id}/day`);
  await expect(page.getByText("todavía no llegó")).toBeVisible();
  await page.goto(`/admin/bookings/${id}/day`);
  await expect(page.getByText("ya no está pendiente")).toBeVisible();
});

test("the receipt of an old cancelled booking is deleted, but it is still recognized", async ({
  page,
}) => {
  const [first, second] = [await createAccount(), await createAccount()];
  const content = `%PDF-1.4 ${randomUUID()}`;
  const supabase = serviceClient();
  // Far away, so it is on the first page of the history.
  const old = await createBooking(first, 3650, content);
  const { data } = await supabase
    .from("bookings")
    .update({
      status: "cancelled",
      reviewed_at: new Date(Date.now() - 8 * DAY_IN_MS).toISOString(),
    })
    .eq("id", old.id)
    .select("receipt_path")
    .single();
  // What the daily task does. It would skip this file, because it was uploaded just now.
  const removed = await supabase.storage.from("receipts").remove([data!.receipt_path]);
  expect(removed.error).toBeNull();
  await createBooking(second, -3, content);

  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await expect(item(page, second)).toContainText(first.fullName);
  await page.goto("/admin/bookings?view=history");
  await expect(item(page, first)).toContainText("El comprobante se borra a los 7 días.");
  await expect(item(page, first).getByRole("link", { name: "Ver comprobante" })).toHaveCount(0);
});
