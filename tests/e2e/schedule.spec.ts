import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin, serviceClient } from "./accounts";
import { chooseDay } from "./calendar";
import { openAdminSection } from "./admin-section";
import { inbox } from "./inbox";

/** The line of a day, which opens its fields. */
const line = (page: Page, day: string) =>
  page.locator("summary").filter({ hasText: new RegExp(`^${day}:`) });

/** Leaves a date without special hours and not closed. */
async function clearDate(date: string) {
  const supabase = serviceClient();
  const results = await Promise.all([
    supabase.from("closed_dates").delete().eq("closed_on", date),
    supabase.from("special_dates").delete().eq("special_on", date),
  ]);
  for (const { error } of results) if (error) throw error;
}

/** Leaves a weekday closed and a date without changes, as a test that stopped in the middle did not. */
async function reset(weekday: number, date: string) {
  await clearDate(date);
  const supabase = serviceClient();
  const hours = { first_opens: null, first_closes: null, second_opens: null, second_closes: null };
  const results = await Promise.all([
    supabase
      .from("opening_days")
      .update({ open: false, ...hours })
      .eq("weekday", weekday),
    supabase.from("bookings").delete().eq("booking_date", date),
  ]);
  for (const { error } of results) if (error) throw error;
}

/** While the page changes, it can be without its title for a moment. */
async function expectAccessible(page: Page) {
  await expect(page).toHaveTitle(/./);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
}

test("an admin changes a day and closes a date, and the home page shows it", async ({
  page,
}, testInfo) => {
  // The projects run at the same time on one database, so each one uses its own day.
  const isPhone = testInfo.project.name === "phone";
  const day = isPhone ? "Domingo" : "Lunes";
  const [date, shown] = isPhone ? ["2035-05-01", "01/05/2035"] : ["2035-12-25", "25/12/2035"];
  await reset(isPhone ? 0 : 1, date!);

  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Días y horarios");
  const form = page.getByRole("form", { name: day });
  const save = form.getByRole("button", { name: "Guardar" });
  await expect(line(page, day)).toHaveText(`${day}: Cerrado`);
  await expect(form).toBeHidden();
  await line(page, day).click();
  // A closed day has no hours to write.
  await expect(form.getByLabel("Abre", { exact: true })).toBeHidden();
  await form.getByLabel("Abierto").check();
  await form.getByLabel("Abre", { exact: true }).fill("10:30");
  await form.getByLabel("Cierra", { exact: true }).fill("09:00");
  await save.click();
  await expect(form.getByText("Debe cerrar después de abrir.")).toBeVisible();
  await expect(form.getByLabel("Abierto")).toBeChecked();

  await form.getByLabel("Cierra", { exact: true }).fill("13:30");
  await save.click();
  await expect(form.getByRole("status")).toBeVisible();
  await expect(form.getByLabel("Abierto")).toBeChecked();
  await expect(form.getByLabel("Cierra", { exact: true })).toHaveValue("13:30");
  await expect(line(page, day)).toHaveText(`${day}: 10:30 a 13:30`);

  const close = page.getByRole("form", { name: "Cerrar una fecha" });
  await close.getByLabel("Fecha").fill(date);
  await close.getByLabel("Motivo").fill("Feriado");
  await close.getByRole("button").click();
  const reopen = page.getByRole("button", { name: `Volver a abrir el ${shown}` });
  await expect(reopen).toBeVisible();

  await page.goto("/");
  const hours = page.getByRole("region", { name: "Horarios" });
  // Another test can have special hours on a date of this weekday, which has its own line.
  const week = hours.getByRole("listitem").filter({ hasText: day, hasNotText: /\d\d\/\d\d\// });
  await expect(week).toContainText("10:30 a 13:30");
  await expect(page.getByText(shown)).toBeVisible();

  await page.goto("/admin/schedule");
  await reopen.click();
  await expect(reopen).toBeHidden();
  await line(page, day).click();
  // Closing a day ignores its hours, so one that is wrong and hidden does not stop it.
  await form.getByLabel("Cierra", { exact: true }).fill("09:00");
  // Nor does one without its minutes, which the browser refuses.
  const again = form.getByLabel("Vuelve a abrir");
  await again.pressSequentially("10");
  expect(await again.evaluate((input: HTMLInputElement) => input.validity.badInput)).toBe(true);
  await form.getByLabel("Abierto").uncheck();
  await save.click();
  // Another test may have booked this day while it was open.
  const goOn = page.getByRole("button", { name: "Sí, continuar" });
  await expect(form.getByRole("status").or(goOn)).toBeVisible();
  if (await goOn.isVisible()) await goOn.click();
  await expect(form.getByRole("status")).toBeVisible();
  await expect(form.getByLabel("Abierto")).not.toBeChecked();
  await expect(form.getByLabel("Abre", { exact: true })).toBeHidden();
  await expect(line(page, day)).toHaveText(`${day}: Cerrado`);
  await form.getByLabel("Abierto").check();
  await expect(form.getByLabel("Cierra", { exact: true })).toHaveValue("13:30");
  // An open day does need its minutes, and the browser says so.
  await again.pressSequentially("10");
  await save.click();
  await expect(again).toBeFocused();
  await expect(line(page, day)).toHaveText(`${day}: Cerrado`);
  await page.goto("/");
  await expect(week).toContainText("Cerrado");
});

test("an admin opens a single date, and customers can book it", async ({ page }, testInfo) => {
  // The last dates that customers can book, so other tests do not choose them.
  const daysAhead = testInfo.project.name === "phone" ? 28 : 29;
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(Date.now() + daysAhead * 86_400_000);
  const shown = date.split("-").reverse().join("/");
  // A test that stopped in the middle leaves it open or closed.
  await clearDate(date);

  await loginAsAdmin(page, await createAccount("admin"));
  await openAdminSection(page, "Días y horarios");
  const form = page.getByRole("form", { name: "Abrir una fecha" });
  const save = form.getByRole("button", { name: "Abrir esta fecha" });
  await form.getByLabel("Fecha").fill(date);
  await form.getByLabel("Abre", { exact: true }).fill("10:05");
  await save.click();
  await expect(form.getByText("Escribe a qué hora cierra.")).toBeVisible();
  await form.getByLabel("Cierra", { exact: true }).fill("12:55");
  await save.click();
  const remove = page.getByRole("button", { name: new RegExp(`Quitar .* ${shown}`) });
  await expect(remove).toBeVisible();

  await page.goto("/");
  await expect(page.getByText(`${shown}: 10:05 a 12:55`)).toBeVisible();
  await page.goto("/bookings/new");
  await chooseDay(page, date);
  await expect(page.getByText("10:05 a 12:55")).toBeVisible();

  // A closed date wins, and the list of special dates says so.
  await page.goto("/admin/schedule");
  const special = page.getByRole("listitem").filter({ has: remove });
  await expect(special).not.toContainText("(cerrada)");
  const close = page.getByRole("form", { name: "Cerrar una fecha" });
  await close.getByLabel("Fecha").fill(date);
  await close.getByLabel("Motivo").fill("Feriado");
  await close.getByRole("button").click();
  await expect(special).toContainText("(cerrada)");
  await page.getByRole("button", { name: `Volver a abrir el ${shown}` }).click();
  await expect(special).not.toContainText("(cerrada)");

  await remove.click();
  await expect(remove).toBeHidden();
  await page.goto("/");
  await expect(page.getByText(`${shown}: 10:05 a 12:55`)).toHaveCount(0);
});

test("closing a date comes first, and saving a day keeps what is written in another", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === "desktop", "The page is long only on a phone");

  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/schedule");
  const titles = page.getByRole("heading", { level: 2 });
  // The other tests may leave bookings on closed days.
  await expect(titles.filter({ hasNotText: "Turnos en días cerrados" })).toHaveText([
    "Fechas cerradas",
    "Fechas con horario especial",
    "Horario de la semana",
  ]);

  // Saving the hours that a day already has changes nothing for the other tests.
  await line(page, "Miércoles").click();
  await line(page, "Viernes").click();
  const friday = page.getByRole("form", { name: "Viernes" });
  await friday.getByLabel("Abre", { exact: true }).fill("11:11");
  await friday.getByLabel("Cierra", { exact: true }).fill("12:12");
  const wednesday = page.getByRole("form", { name: "Miércoles" });
  await wednesday.getByRole("button", { name: "Guardar" }).click();
  await expect(wednesday.getByRole("status")).toBeVisible();
  await expect(friday.getByLabel("Abre", { exact: true })).toHaveValue("11:11");
  await expect(friday.getByLabel("Cierra", { exact: true })).toHaveValue("12:12");

  // Closing a day hides its hours, and opening it again shows them.
  await friday.getByLabel("Abierto").uncheck();
  await expect(friday.getByLabel("Abre", { exact: true })).toBeHidden();
  await friday.getByLabel("Abierto").check();
  await expect(friday.getByLabel("Abre", { exact: true })).toHaveValue("11:11");
});

/** A date of this weekday that is not in the first days, which the other tests choose. */
function dateOn(weekday: number) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(Date.now());
  const first = Date.parse(today) + 8 * 86_400_000;
  const days = (weekday - new Date(first).getUTCDay() + 7) % 7;
  return new Date(first + days * 86_400_000).toISOString().slice(0, 10);
}

/** A customer with a booking on a date, without the UI. */
async function createBooking(booking_date: string, status: "pending" | "confirmed") {
  const supabase = serviceClient();
  const customer = await createAccount();
  const find = async (table: string, column: string, value: string) => {
    const { data, error } = await supabase.from(table).select("id").eq(column, value).single();
    if (error) throw error;
    return data.id as string;
  };
  const customer_id = await find("profiles", "email", customer.email);
  const { error } = await supabase.from("bookings").insert({
    customer_id,
    service_id: await find("services", "name", "Corte"),
    booking_date,
    status,
    price_cents: 1500000,
    points: 100,
    receipt_path: `${customer_id}/${randomUUID()}.pdf`,
  });
  if (error) throw error;
  return customer;
}

test("closing a day with bookings asks first, and tells those customers", async ({
  page,
}, testInfo) => {
  // The tests of this file run one after another, so nobody else changes this weekday.
  const isPhone = testInfo.project.name === "phone";
  const day = isPhone ? "Domingo" : "Lunes";
  const date = dateOn(isPhone ? 0 : 1);
  const shown = date.split("-").reverse().join("/");
  const supabase = serviceClient();
  await reset(isPhone ? 0 : 1, date);
  const openDate = async () => {
    const { error } = await supabase
      .from("special_dates")
      .insert({ special_on: date, first_opens: "10:00", first_closes: "13:00" });
    if (error) throw error;
  };
  await openDate();
  const confirmed = await createBooking(date, "confirmed");
  const emails = async (person: typeof confirmed) =>
    (await inbox(person)).filter(({ subject }) => subject.includes(shown));

  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/schedule");
  const left = page.getByRole("region", { name: "Turnos en días cerrados" });
  const customer = left.getByRole("listitem").filter({ hasText: confirmed.fullName });
  await expect(customer).toHaveCount(0);
  const warning = page.getByRole("alert").filter({ hasText: /Hay \d+ turnos? \(/ });
  const goOn = page.getByRole("button", { name: "Sí, continuar" });

  // Removing the special hours of a date.
  const remove = page.getByRole("button", { name: new RegExp(`Quitar .* ${shown}`) });
  await remove.click();
  await expect(warning).toContainText("Hay 1 turno (1 confirmado)");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Volver", exact: true }).click();
  await expect(warning).toBeHidden();
  await page.reload();
  await expect(remove).toBeVisible();
  expect(await emails(confirmed)).toEqual([]);
  await remove.click();
  await goOn.click();
  await expect(remove).toBeHidden();
  await expect(page.getByText("Quitamos esa fecha. Les avisamos por correo.")).toBeVisible();
  await expect(customer).toContainText("Corte");
  await expect(customer.getByRole("link")).toHaveAttribute("href", /wa\.me\/5491123456789\?text=/);
  expect(await emails(confirmed)).toHaveLength(1);
  await expectAccessible(page);

  // Closing a weekday.
  const form = page.getByRole("form", { name: day });
  const save = form.getByRole("button", { name: "Guardar" });
  await line(page, day).click();
  await form.getByLabel("Abierto").check();
  await form.getByLabel("Abre", { exact: true }).fill("10:30");
  await form.getByLabel("Cierra", { exact: true }).fill("13:30");
  await save.click();
  await expect(form.getByRole("status")).toBeVisible();
  await expect(customer).toHaveCount(0);
  const pending = await createBooking(date, "pending");
  await form.getByLabel("Abierto").uncheck();
  await save.click();
  await expect(warning).toBeVisible();
  await expect(line(page, day)).toHaveText(`${day}: 10:30 a 13:30`);
  // The warning is about the day as it was sent, so changing the form takes it away.
  await form.getByLabel("Abierto").check();
  await expect(warning).toBeHidden();
  await form.getByLabel("Abierto").uncheck();
  await save.click();
  await goOn.click();
  await expect(line(page, day)).toHaveText(`${day}: Cerrado`);
  await expect(form.getByRole("status")).toContainText("Les avisamos por correo.");
  expect(await emails(confirmed)).toHaveLength(2);
  expect((await emails(pending))[0]!.html).toContain("no canceles el turno");

  // Closing a date.
  await openDate();
  await page.reload();
  await expect(customer).toHaveCount(0);
  const close = page.getByRole("form", { name: "Cerrar una fecha" });
  await close.getByLabel("Fecha").fill(date);
  await close.getByLabel("Motivo").fill("Feriado");
  await close.getByRole("button").click();
  await expect(warning).toContainText("Hay 2 turnos (1 confirmado y 1 pendiente)");
  await expect(close.getByLabel("Motivo")).toHaveValue("Feriado");
  // With another date in the form, nobody can close the one of the warning by mistake.
  await close.getByLabel("Fecha").fill(dateOn(3));
  await expect(warning).toBeHidden();
  await close.getByLabel("Fecha").fill(date);
  await close.getByRole("button").click();
  await page.getByRole("button", { name: `Sí, cerrar el ${day.toLowerCase()} ${shown}` }).click();
  await expect(page.getByText(`${shown}: Feriado`)).toBeVisible();
  await expect(customer).toBeVisible();
  expect(await emails(pending)).toHaveLength(2);

  await reset(isPhone ? 0 : 1, date);
});
