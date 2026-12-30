import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import {
  createAccount,
  loginAsAdmin,
  loginAsCustomer,
  serviceClient,
  type Person,
} from "./accounts";
import { chooseDay } from "./calendar";

const item = (page: Page, person: Person) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: person.fullName }) });

async function customerId({ email }: Person) {
  const { data, error } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  if (error) throw error;
  return data.id as string;
}

/** Books without the UI, because the shop may be closed on the day that the test needs. */
async function createBooking(person: Person, booking_date: string) {
  const supabase = serviceClient();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  if (service.error) throw service.error;
  const { error } = await supabase.from("bookings").insert({
    customer_id: await customerId(person),
    service_id: service.data.id,
    booking_date,
    price_cents: 1500000,
    points: 100,
    pay_at_shop: true,
  });
  if (error) throw error;
}

const dayFromToday = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(
    Date.now() + days * 86_400_000,
  );

test("a customer books to pay at the shop, and an admin collects it", async ({ page, browser }) => {
  const customer = await createAccount();
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Corte $15.000", exact: true }).check();
  await chooseDay(page, 0);
  const reserve = page.getByRole("button", { name: "Reservar" });
  await expect(reserve).toBeDisabled();
  await expect(page.getByText("transferencia tienen prioridad")).toBeVisible();
  await page.getByRole("radio", { name: "Pagar en el local" }).check();
  await expect(page.getByText("Datos para transferir")).toBeHidden();
  await expect(page.getByText("Total: $15.000.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await reserve.click();

  await expect(page.getByText("Reservamos tu turno")).toBeVisible();
  const booking = page.getByRole("listitem").filter({ hasText: "Corte" });
  await expect(booking).toContainText("Reservado: pagas en el local");
  await expect(booking).toContainText("En la barbería pagas $15.000.");
  await expect(booking).toContainText("transferencia tienen prioridad");

  // Only one at a time. A transfer still works.
  await page.goto("/bookings/new");
  await expect(page.getByRole("radio", { name: "Pagar en el local" })).toBeDisabled();
  await expect(page.getByText("Ya tienes un turno para pagar en el local.")).toBeVisible();
  await expect(page.getByLabel("Comprobante")).toBeEnabled();

  const context = await browser.newContext();
  const admin = await context.newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.goto("/admin/bookings");
  await expect(item(admin, customer)).toHaveCount(0);
  await admin.goto("/admin/bookings?view=upcoming");
  await expect(item(admin, customer)).toContainText("Paga en el local");
  await expect(item(admin, customer)).toContainText("Falta cobrar $15.000 en el local.");
  await expect(item(admin, customer).getByRole("link", { name: "Ver comprobante" })).toHaveCount(0);
  expect((await new AxeBuilder({ page: admin }).analyze()).violations).toEqual([]);
  await item(admin, customer).getByRole("button", { name: "Cobré $15.000" }).click();
  await expect(admin.getByRole("dialog")).toContainText("solo si ya pagó");
  await admin.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(admin.getByText("Confirmamos el turno")).toBeVisible();
  await expect(item(admin, customer)).toContainText("Confirmado");
  await expect(item(admin, customer)).not.toContainText("Falta cobrar");
  await context.close();

  await page.goto("/bookings");
  await expect(booking).toContainText("Confirmado");
  await expect(booking).not.toContainText("En la barbería pagas");
});

test("a customer cancels a booking to pay at the shop without losing anything", async ({
  page,
}) => {
  const customer = await createAccount();
  await createBooking(customer, dayFromToday(2));
  await loginAsCustomer(page, customer);
  await page.goto("/bookings");
  await page.getByRole("button", { name: /^Cancelar turno/ }).click();
  await expect(page.getByRole("dialog")).toContainText("no debes nada");
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Cancelamos tu turno.")).toBeVisible();
  await expect(page.getByText("a tu favor")).toHaveCount(0);
});

test("an admin closes the booking of a customer who never came to pay", async ({ page }) => {
  const customer = await createAccount();
  await createBooking(customer, dayFromToday(-1));
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings");
  await expect(item(page, customer)).toContainText("Su día ya pasó.");
  await item(page, customer).getByRole("button", { name: "No vino: " }).click();
  await expect(page.getByRole("dialog")).toContainText("no debe nada");
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Marcamos que el cliente no vino.")).toBeVisible();
  await expect(item(page, customer)).toHaveCount(0);
  // The history can have many pages by now, because every test adds to it.
  await page.context().clearCookies();
  await loginAsCustomer(page, customer);
  await page.goto("/bookings");
  await expect(page.getByRole("listitem").filter({ hasText: "Corte" })).toContainText(
    "No asististe",
  );
  await expect(page.getByText("a tu favor")).toHaveCount(0);
});

test("the bookings paid by transfer go first in their day", async ({ page }) => {
  const [unpaid, paid] = [await createAccount(), await createAccount()];
  const today = dayFromToday(0);
  await createBooking(unpaid, today);
  const supabase = serviceClient();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  const id = await customerId(paid);
  const { error } = await supabase.from("bookings").insert({
    customer_id: id,
    service_id: service.data!.id,
    booking_date: today,
    status: "confirmed",
    price_cents: 1500000,
    points: 100,
    receipt_path: `${id}/transfer.pdf`,
  });
  expect(error).toBeNull();
  await loginAsAdmin(page, await createAccount("admin"));
  await page.goto("/admin/bookings?view=upcoming");
  await expect(item(page, unpaid)).toBeVisible();
  const names = await page.getByRole("main").getByRole("heading", { level: 2 }).allTextContents();
  const position = ({ fullName }: Person) => names.findIndex((name) => name.includes(fullName));
  expect(position(paid)).toBeGreaterThanOrEqual(0);
  expect(position(paid)).toBeLessThan(position(unpaid));
});
