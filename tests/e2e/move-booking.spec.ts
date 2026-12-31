import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  createAccount,
  loginAsAdmin,
  loginAsCustomer,
  serviceClient,
  type Person,
} from "./accounts";
import { calendar } from "./calendar";
import { inbox } from "./inbox";

const DAY_IN_MS = 86_400_000;

/** The open days of the page after today, on Thursdays or on the others. */
async function openDates(page: Page, thursday: boolean) {
  const dates = await calendar(page)
    .locator("input:enabled")
    .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
  const tomorrow = await calendar(page).locator("input").nth(1).inputValue();
  return dates.filter(
    (date) => date >= tomorrow && (new Date(date).getUTCDay() === 4) === thursday,
  );
}

/** Adds a booking to pay at the shop, and returns its id. */
async function addBooking(person: Person, columns: Record<string, unknown>) {
  const supabase = serviceClient();
  const [customer, service] = await Promise.all([
    supabase.from("profiles").select("id").eq("email", person.email).single(),
    supabase.from("services").select("id").eq("name", "Barba").single(),
  ]);
  const { data, error } = await supabase
    .from("bookings")
    .insert({
      customer_id: customer.data!.id,
      service_id: service.data!.id,
      price_cents: 1000000,
      points: 100,
      pay_at_shop: true,
      ...columns,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

test("a customer changes the day without paying again, up to three times", async ({
  page,
  browser,
}) => {
  // It waits for many emails.
  test.slow();
  const admin = await createAccount("admin");
  const { error } = await serviceClient()
    .from("profiles")
    .update({ booking_alerts: true })
    .eq("email", admin.email);
  if (error) throw error;
  const customer = await createAccount();
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  const [[thursday], [first, second]] = [await openDates(page, true), await openDates(page, false)];
  await addBooking(customer, { booking_date: first });

  await page.goto("/bookings");
  await page.getByRole("link", { name: "Cambiar el día: Barba" }).click();
  await expect(page.getByRole("heading", { name: "Cambiar el día" })).toBeVisible();
  const change = page.getByRole("button", { name: "Cambiar el día" });
  await expect(change).toBeDisabled();
  const current = calendar(page).locator(`input[value="${first}"]`);
  await expect(current).toBeDisabled();
  await expect(current).toHaveAccessibleName(/el día de tu turno/);

  // Thursdays give double points, and the customer reads it first.
  await calendar(page).locator(`input[value="${thursday}"]`).check();
  await expect(page.getByText("Suma 200 puntos en lugar de 100")).toBeVisible();
  await expect(page.getByText("Después te quedan 2 cambios de día.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await change.click();
  await expect(page).toHaveURL("/bookings");
  await expect(page.getByRole("status")).toContainText("Cambiamos el día de tu turno");
  await expect(page.getByRole("listitem").filter({ hasText: /jueves/i })).toHaveCount(1);

  const alerts = async () =>
    (await inbox(admin)).filter(({ html }) => html.includes(customer.fullName));
  await expect.poll(async () => (await alerts()).length).toBe(1);
  const [alert] = await alerts();
  expect(alert!.subject).toMatch(/^Turno cambiado: jueves /);
  expect(alert!.html).toContain("Antes: ");

  // The admin sees the new day.
  const panel = await (await browser.newContext()).newPage();
  await loginAsAdmin(panel, admin);
  await panel.goto("/admin/bookings?view=upcoming");
  const ticket = panel.getByRole("listitem").filter({ hasText: customer.fullName });
  await expect(ticket).toContainText("suma 200 puntos");
  await panel.context().close();

  for (const day of [first!, second!]) {
    await page.getByRole("link", { name: "Cambiar el día: Barba" }).click();
    await calendar(page).locator(`input[value="${day}"]`).check();
    if (day === second) await expect(page.getByText("Es el último cambio de día")).toBeVisible();
    await change.click();
    await expect(page).toHaveURL("/bookings");
  }
  await expect(page.getByRole("link", { name: "Cambiar el día" })).toHaveCount(0);

  // Those three changes already sent the alerts of the day, so another booking sends no more.
  const sent = async (subject: string) =>
    (await alerts()).filter((email) => email.subject.startsWith(subject)).length;
  const cancel = async () => {
    await page.getByRole("button", { name: "Cancelar turno" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
    await expect(page.getByRole("button", { name: "Cancelar turno" })).toHaveCount(0);
  };
  await expect.poll(() => sent("Turno cambiado: ")).toBe(3);
  await cancel();
  await expect.poll(() => sent("Turno cancelado: ")).toBe(1);
  await addBooking(customer, { booking_date: first });
  await page.reload();
  await page.getByRole("link", { name: "Cambiar el día: Barba" }).click();
  await calendar(page).locator(`input[value="${second}"]`).check();
  await change.click();
  await expect(page).toHaveURL("/bookings");
  await cancel();
  await expect.poll(() => sent("Turno cancelado: ")).toBe(2);
  expect(await sent("Turno cambiado: ")).toBe(3);
});

test("a booking with the birthday discount only moves to the days of the discount", async ({
  page,
}) => {
  const customer = await createAccount();
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  const [birthday] = await openDates(page, false);
  const { error } = await serviceClient()
    .from("profiles")
    .update({ birth_date: `2000${birthday!.slice(4)}` })
    .eq("email", customer.email);
  if (error) throw error;
  const id = await addBooking(customer, {
    booking_date: birthday,
    birthday_year: Number(birthday!.slice(0, 4)),
    points: 0,
  });

  await page.goto(`/bookings/${id}/day`);
  await expect(page.getByText("solo puedes pasarlo a otro de los días")).toBeVisible();
  // Three open days, and one of them is the current one.
  const enabled = calendar(page).locator("input:enabled");
  await expect(enabled).toHaveCount(2);
  await expect(
    calendar(page)
      .getByRole("radio", { name: /sin tu descuento de cumpleaños/ })
      .first(),
  ).toBeDisabled();
  await enabled.last().check();
  await page.getByRole("button", { name: "Cambiar el día" }).click();
  await expect(page.getByRole("status")).toContainText("Cambiamos el día de tu turno");
});

test("a customer reads why a day cannot be changed, and does not see other bookings", async ({
  page,
}) => {
  const [customer, other] = [await createAccount(), await createAccount()];
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  const today = await calendar(page).locator("input").first().inputValue();
  const late = await addBooking(customer, { booking_date: today });
  const foreign = await addBooking(other, {
    booking_date: new Date(Date.parse(today) + 3 * DAY_IN_MS).toISOString().slice(0, 10),
  });
  await page.goto("/bookings");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Cambiar el día" })).toHaveCount(0);
  await page.goto(`/bookings/${late}/day`);
  await expect(page.getByText("hasta el día anterior al turno")).toBeVisible();
  await page.goto(`/bookings/${foreign}/day`);
  await expect(page.getByRole("heading", { name: "Cambiar el día" })).toHaveCount(0);
});
