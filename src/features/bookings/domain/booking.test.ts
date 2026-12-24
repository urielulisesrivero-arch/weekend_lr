import { expect, it } from "vitest";
import { bookingErrorMessage, bookingSchema } from "./booking";

const valid = {
  service_id: "c632867b-1e5e-4149-a346-fc8ff75c07be",
  date: "2026-12-24",
  receipt_path: "user/receipt.pdf",
  price_cents: "1500000",
  discount: "AB12C",
};

it("accepts a service, a day, a receipt, and the price", () => {
  expect(bookingSchema.parse(valid)).toEqual({
    ...valid,
    price_cents: 1500000,
    discount: { code: "AB12C", birthday: false },
  });
});

it.each(["service_id", "date", "receipt_path", "price_cents"])("requires %s", (field) => {
  const result = bookingSchema.safeParse({ ...valid, [field]: "" });
  expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
});

it.each([
  ["", { code: null, birthday: false }],
  ["birthday", { code: null, birthday: true }],
])("reads the discount %j", (value, discount) => {
  expect(bookingSchema.parse({ ...valid, discount: value }).discount).toEqual(discount);
});

it.each([
  [{ message: "day_closed" }, "Ese día ya no está disponible"],
  [{ message: "booking_in_the_past" }, "Ese día ya no está disponible"],
  [{ message: "service_not_available" }, "Ese servicio ya no está disponible"],
  [{ message: "price_changed" }, "El precio de este servicio cambió"],
  [{ message: "code_not_available" }, "Ese código de descuento ya no se puede usar"],
  [{ message: "birthday_not_available" }, "El descuento de cumpleaños no está disponible"],
  [{ message: "receipt_required" }, "No encontramos el comprobante"],
  [{ message: "duplicate key value", code: "23505" }, "Ese comprobante ya se usó"],
  [{ message: "anything else" }, "No pudimos reservar"],
])("explains %j", (error, text) => {
  expect(bookingErrorMessage(error)).toContain(text);
});
