import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createAccount, loginAsCustomer, serviceClient, type Person } from "./accounts";

const receipt = {
  name: "comprobante.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4 test"),
};

async function customerId({ email }: Person) {
  const { data, error } = await serviceClient()
    .from("profiles")
    .select("id")
    .eq("email", email)
    .single();
  if (error) throw error;
  return data.id as string;
}

test("a customer with too many pending bookings is told before paying", async ({ page }) => {
  const customer = await createAccount();
  const customer_id = await customerId(customer);
  const supabase = serviceClient();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  if (service.error) throw service.error;
  // Far away, because the test of the schedule counts the bookings of a near date.
  const booking_date = "2031-01-17";
  const { error } = await supabase.from("bookings").insert(
    Array.from({ length: 5 }, () => ({
      customer_id,
      service_id: service.data.id,
      booking_date,
      status: "pending",
      price_cents: 1500000,
      points: 100,
      receipt_path: `${customer_id}/${randomUUID()}.pdf`,
    })),
  );
  if (error) throw error;

  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  await expect(page.getByText("Ya tienes 5 turnos pendientes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reservar" })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("main").getByRole("link", { name: "Mis turnos" }).last().click();
  await page
    .getByRole("button", { name: /^Cancelar/ })
    .first()
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, continuar" }).click();
  await expect(page.getByText("Cancelamos tu turno.")).toBeVisible();
  await page.goto("/bookings/new");
  await expect(page.getByRole("button", { name: "Reservar" })).toBeVisible();
  // So they do not move the bookings of other tests to another page.
  const cleaned = await supabase
    .from("bookings")
    .update({ status: "cancelled" })
    .eq("customer_id", customer_id);
  expect(cleaned.error).toBeNull();
});

test("a customer who uploads too many receipts reads what to do", async ({ page }) => {
  const customer = await createAccount();
  const id = await customerId(customer);
  const bucket = serviceClient().storage.from("receipts");
  for (let count = 0; count < 9; count++) {
    const { error } = await bucket.upload(`${id}/${randomUUID()}.pdf`, receipt.buffer, {
      contentType: receipt.mimeType,
    });
    if (error) throw error;
  }
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await expect(page.getByText("Comprobante subido")).toBeVisible();
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await expect(page.getByText("Subiste muchos comprobantes sin reservar.")).toBeVisible();
  // The one that was there still works.
  await expect(page.getByText("Sigue el comprobante que ya habías subido.")).toBeVisible();
});

test("a customer with too many receipts of cancelled bookings reads what to do", async ({
  page,
}) => {
  const customer = await createAccount();
  const customer_id = await customerId(customer);
  const supabase = serviceClient();
  const service = await supabase.from("services").select("id").eq("name", "Corte").single();
  if (service.error) throw service.error;
  const { error } = await supabase.from("bookings").insert(
    Array.from({ length: 20 }, () => ({
      customer_id,
      service_id: service.data.id,
      booking_date: "2031-01-16",
      status: "cancelled",
      price_cents: 1500000,
      points: 100,
      receipt_path: `${customer_id}/${randomUUID()}.pdf`,
    })),
  );
  if (error) throw error;
  await loginAsCustomer(page, customer);
  await page.goto("/bookings/new");
  await page.getByLabel("Comprobante").setInputFiles(receipt);
  await expect(page.getByText("Si ya transferiste, escríbenos para resolverlo.")).toBeVisible();
  // So they do not move the bookings of other tests to another page.
  const deleted = await supabase.from("bookings").delete().eq("customer_id", customer_id);
  expect(deleted.error).toBeNull();
});
