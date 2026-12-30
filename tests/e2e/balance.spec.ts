import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer, serviceClient } from "./accounts";
import { chooseDay } from "./calendar";

/** Leaves $15.000 in favor of the customer, the price of a cut. */
async function createCustomerWithBalance() {
  const person = await createAccount();
  const supabase = serviceClient();
  const profile = await supabase.from("profiles").select("id").eq("email", person.email).single();
  if (profile.error) throw profile.error;
  const customer_id = profile.data.id as string;
  const { error } = await supabase
    .from("balance_movements")
    .insert({ customer_id, amount_cents: 1500000, note: "Canceló un corte" });
  if (error) throw error;
  return { ...person, id: customer_id };
}

test("a customer books with the money in favor, and an admin settles the difference", async ({
  page,
  browser,
}) => {
  const customer = await createCustomerWithBalance();
  await loginAsCustomer(page, customer);
  await page.goto("/bookings");
  await expect(page.getByText("Tienes $15.000 a favor.")).toBeVisible();
  await page.getByRole("navigation").getByRole("link", { name: "Reservar" }).click();

  const receipt = page.getByRole("button", { name: "Subir comprobante" });
  await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
  await expect(page.getByText("Te quedan $5.000 a favor.")).toBeVisible();
  await expect(receipt).toBeHidden();
  const useBalance = page.getByRole("checkbox", { name: "Usar mi plata a favor" });
  await useBalance.uncheck();
  await expect(page.getByText("Total a transferir $10.000")).toBeVisible();
  await expect(receipt).toBeVisible();
  await expect(page.getByText("Para reservar falta: el día y el comprobante.")).toBeVisible();
  await useBalance.check();
  await expect(page.getByText("Para reservar falta: el día.")).toBeVisible();

  await page.getByRole("radio", { name: "Corte y barba $17.000" }).check();
  await expect(page.getByText("Pagas los $2.000 que faltan en la barbería.")).toBeVisible();
  await chooseDay(page, 1);
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem")).toContainText("Pendiente: falta que lo confirmemos");
  await expect(page.getByText("Debes $2.000.")).toBeVisible();
  await expect(page.getByRole("listitem")).toContainText("En la barbería pagas $2.000.");
  await page.goto("/bookings/new");
  await expect(useBalance).toHaveCount(0);
  await expect(receipt).toBeVisible();

  const context = await browser.newContext();
  const admin = await context.newPage();
  const author = await createAccount("admin");
  await loginAsAdmin(admin, author);
  await admin.goto("/admin/bookings");
  const booking = admin.getByRole("listitem").filter({ hasText: customer.fullName });
  await expect(booking).toContainText("Pendiente: falta que lo confirmemos");
  await expect(booking).toContainText("Pagado con su plata a favor, sin comprobante.");
  await expect(booking).toContainText("Debe $2.000");
  await expect(booking.getByRole("link", { name: "Ver comprobante" })).toHaveCount(0);
  await booking.getByRole("link", { name: "Saldo y notas" }).click();
  await expect(
    admin.getByRole("heading", { name: `Saldo y notas de ${customer.fullName}` }),
  ).toBeVisible();
  await expect(admin.getByRole("listitem")).toHaveCount(2);
  await expect(admin.getByRole("listitem").first()).toContainText("(-$17.000)");
  expect((await new AxeBuilder({ page: admin }).analyze()).violations).toEqual([]);

  const form = admin.getByRole("form", { name: "Agregar una nota" });
  const save = form.getByRole("button", { name: "Guardar nota" });
  await form.getByLabel("Solo una nota, sin plata").check();
  await form.getByLabel("Monto en pesos").fill("2.000");
  await form.getByLabel("Nota", { exact: true }).fill("Pagó la diferencia");
  await save.click();
  await expect(form.getByText("Borra el monto")).toBeVisible();
  await expect(form.getByLabel("Nota", { exact: true })).toHaveValue("Pagó la diferencia");
  await form.getByLabel("Tiene plata a favor, o pagó lo que debía").check();
  await save.click();
  await expect(form.getByRole("status")).toContainText("Guardamos la nota.");
  await expect(admin.getByText("Sin saldo.")).toBeVisible();
  await expect(admin.getByRole("listitem").first()).toContainText("Pagó la diferencia (+$2.000)");
  await expect(admin.getByRole("listitem").first()).toContainText(
    `La escribió ${author.fullName}.`,
  );
  // The other note was not written from the panel, and the use of the balance is not a note.
  await expect(admin.getByText("Se escribió sin una cuenta de admin.")).toHaveCount(1);
  await expect(admin.getByText("La escribió")).toHaveCount(1);
  await context.close();

  await page.goto("/bookings");
  await expect(page.getByRole("listitem")).toBeVisible();
  await expect(page.getByText("Debes")).toHaveCount(0);
  await expect(page.getByText("Pagó la diferencia")).toHaveCount(0);
});

test("an admin records the payment of the difference from the booking", async ({
  page,
  browser,
}) => {
  const customer = await createCustomerWithBalance();
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Corte y barba $17.000" }).check();
  await chooseDay(page, 0);
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem")).toContainText("En la barbería pagas $2.000.");

  const admin = await (await browser.newContext()).newPage();
  await loginAsAdmin(admin, await createAccount("admin"));
  await admin.goto("/admin/bookings");
  const booking = admin.getByRole("listitem").filter({ hasText: customer.fullName });
  await expect(booking).toContainText("Falta cobrar $2.000 en el local.");
  await booking.getByRole("button", { name: "Cobré $2.000: " }).click();
  const dialog = admin.getByRole("dialog");
  await expect(dialog).toContainText("Confirma solo si ya pagó la diferencia en el local.");
  expect((await new AxeBuilder({ page: admin }).analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(admin.getByText("Registramos el cobro.")).toBeVisible();
  await expect(booking).toBeVisible();
  await expect(booking).not.toContainText("Falta cobrar");
  await expect(booking.getByRole("button", { name: "Cobré" })).toHaveCount(0);
  await booking.getByRole("link", { name: "Saldo y notas" }).click();
  await expect(admin.getByText("Sin saldo.")).toBeVisible();
  await expect(admin.getByRole("listitem").first()).toContainText(
    /Pagó en el local la diferencia del turno del .* \(\+\$2\.000\)/,
  );

  await page.reload();
  await expect(page.getByRole("listitem")).toBeVisible();
  await expect(page.getByText(/pagas|Debes/)).toHaveCount(0);

  // They get money in favor again, and owe only for the new booking.
  const { error } = await serviceClient()
    .from("balance_movements")
    .insert({ customer_id: customer.id, amount_cents: 1500000, note: "Canceló otro corte" });
  if (error) throw error;
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Corte y barba $17.000" }).check();
  await chooseDay(page, 1);
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("En la barbería pagas $2.000.")).toHaveCount(1);
});

test("a customer who cancels gets the money in favor back", async ({ page }) => {
  await loginAsCustomer(page, await createCustomerWithBalance());
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Corte $15.000", exact: true }).check();
  await chooseDay(page, 1);
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByText("Tienes $15.000 a favor.")).toHaveCount(0);

  await page.getByRole("button", { name: "Cancelar turno: Corte" }).click();
  await expect(page.getByRole("dialog")).toContainText("el pago queda a tu favor");
  await page.getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByRole("listitem")).toContainText("El pago quedó a tu favor.");
  await expect(page.getByText("Tienes $15.000 a favor.")).toBeVisible();
});

test("a page that shows an old balance does not book with it", async ({ page }) => {
  await loginAsCustomer(page, await createCustomerWithBalance());
  const old = await page.context().newPage();
  for (const [tab, service] of [
    [old, "Corte $15.000"],
    [page, "Barba $10.000"],
  ] as const) {
    await tab.goto("/bookings/new");
    await tab.getByRole("radio", { name: service, exact: true }).check();
    await chooseDay(tab, 1);
  }
  await expect(old.getByText("No tienes que transferir nada.")).toBeVisible();
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByText("Tienes $5.000 a favor.")).toBeVisible();

  await old.getByRole("button", { name: "Reservar" }).click();
  await expect(old.getByText("Tu plata a favor cambió.")).toBeVisible();
  // The page now shows the current balance, and the customer can accept it.
  await expect(old.getByText("Pagas los $10.000 que faltan en la barbería.")).toBeVisible();
  await old.getByRole("button", { name: "Reservar" }).click();
  await expect(old.getByText("Debes $10.000.")).toBeVisible();
});

test("a customer cannot open the notes of an account", async ({ page }) => {
  const customer = await createCustomerWithBalance();
  await loginAsCustomer(page, customer);
  await page.goto(`/admin/users/${customer.id}`);
  await expect(page).toHaveURL(/\/profile$/);
});

test("an account that does not exist is not found", async ({ page }) => {
  await loginAsAdmin(page, await createAccount("admin"));
  for (const id of ["nadie", "00000000-0000-0000-0000-000000000000"]) {
    expect((await page.goto(`/admin/users/${id}`))?.status()).toBe(404);
  }
});
