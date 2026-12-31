import { expect, test, type Page } from "@playwright/test";
import { createAccount, loginAsAdmin, loginAsCustomer } from "./accounts";
import { chooseDay } from "./calendar";
import { inbox, limitEmails } from "./inbox";

const receipt = {
  name: "comprobante.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4 test"),
};

async function book(page: Page) {
  await page.goto("/bookings/new");
  await page.getByRole("radio", { name: "Barba $10.000", exact: true }).check();
  // Not today, because the test also cancels them.
  await chooseDay(page, 1);
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await expect(page.getByText("Comprobante subido")).toBeVisible();
  await page.getByRole("button", { name: "Reservar" }).click();
  await expect(page).toHaveURL("/bookings");
}

test("an admin who wants the alerts gets an email with each new and cancelled booking", async ({
  page,
  browser,
}) => {
  // It waits for many emails.
  test.slow();
  const [admin, other] = [await createAccount("admin"), await createAccount("admin")];
  await loginAsAdmin(page, admin);
  await page.goto("/profile");
  const alerts = page.getByRole("form", {
    name: "Avisos de turnos nuevos, cambiados y cancelados",
  });
  await expect(alerts.getByRole("status")).toHaveText("No los recibes.");
  await alerts.getByRole("button", { name: "Quiero recibir los avisos" }).click();
  await expect(alerts.getByRole("status")).toHaveText("Los recibes por correo.");

  const customer = await createAccount();
  const visitor = await (await browser.newContext()).newPage();
  await loginAsCustomer(visitor, customer);
  await visitor.goto("/profile");
  await expect(visitor.getByText("Avisos de turnos nuevos, cambiados y cancelados")).toHaveCount(0);
  // The other tests also book, so this looks only for the emails about this customer.
  const about = async (person: typeof admin, refused = false) =>
    (await inbox(person, refused)).filter(({ html }) => html.includes(customer.fullName));

  await book(visitor);
  await expect.poll(async () => (await about(admin)).length).toBe(1);
  const [email] = await about(admin);
  expect(email!.from).toBe("turnos@example.com");
  expect(email!.subject).toMatch(/^Turno nuevo: /);
  expect(email!.html).toContain("(Barba)");
  expect(email!.html).toContain("/admin/bookings");
  expect(await about(other)).toEqual([]);

  // The booking is saved even if the email fails.
  await limitEmails(admin.email, true);
  await book(visitor);
  await expect(visitor.getByRole("listitem")).toHaveCount(2);
  // The customer does not wait for the email, so it may be refused a moment later.
  await expect.poll(async () => (await about(admin, true)).length).toBe(1);
  await limitEmails(admin.email, false);

  // One customer cannot use up the emails of the day.
  await book(visitor);
  await expect.poll(async () => (await about(admin)).length).toBe(2);
  await book(visitor);
  await expect(visitor.getByRole("listitem")).toHaveCount(4);

  // Cancelling has its own limit, the same as booking.
  const cancelled = async () =>
    (await about(admin)).filter(({ subject }) => subject.startsWith("Turno cancelado: "));
  const cancel = async () => {
    const left = await visitor.getByRole("button", { name: "Cancelar turno: " }).count();
    await visitor.getByRole("button", { name: "Cancelar turno: " }).first().click();
    await visitor.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
    await expect(visitor.getByRole("button", { name: "Cancelar turno: " })).toHaveCount(left - 1);
  };
  for (const count of [1, 2, 3]) {
    await cancel();
    await expect.poll(async () => (await cancelled()).length).toBe(count);
  }
  const [notice] = await cancelled();
  expect(notice!.html).toContain("canceló su turno");
  expect(notice!.html).toContain("(Barba)");
  await cancel();

  await alerts.getByRole("button", { name: "Dejar de recibir los avisos" }).click();
  await expect(alerts.getByRole("status")).toHaveText("No los recibes.");
  expect(await about(admin)).toHaveLength(5);
});
