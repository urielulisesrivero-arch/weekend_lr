import { expect, it } from "vitest";
import {
  bookingErrorMessage,
  bookingSchema,
  describeBooked,
  describeDay,
  describeMissing,
  isPaymentInFavor,
  MAX_PEOPLE,
} from "./booking";

const valid = {
  service_id: "c632867b-1e5e-4149-a346-fc8ff75c07be",
  companion_service_ids: [] as string[],
  date: "2026-12-24",
  receipt_path: "user/receipt.pdf",
  price_cents: "1500000",
  discount: "AB12C",
  balance_cents: "",
  pay_at_shop: "false",
};

it("accepts a service, a day, a receipt, and the price", () => {
  expect(bookingSchema.parse(valid)).toEqual({
    ...valid,
    price_cents: 1500000,
    discount: { code: "AB12C", birthday: false },
    balance_cents: null,
    pay_at_shop: false,
  });
});

it.each(["service_id", "date", "receipt_path", "price_cents"])("requires %s", (field) => {
  const result = bookingSchema.safeParse({ ...valid, [field]: "" });
  expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
});

it("needs no receipt when it is paid with the balance", () => {
  const booking = bookingSchema.parse({ ...valid, receipt_path: "", balance_cents: "500000" });
  expect(booking.balance_cents).toBe(500000);
});

it.each([
  ["cancelled", true, "transfer", true],
  ["cancelled", false, "transfer", false],
  ["cancelled", false, "balance", true],
  ["cancelled", false, "shop", false],
  ["cancelled", true, "shop", true],
  ["rejected", false, "balance", true],
  ["rejected", false, "transfer", false],
  ["no_show", true, "balance", true],
  ["no_show", true, "transfer", true],
  ["no_show", false, "shop", false],
  ["no_show", true, "shop", true],
  ["confirmed", true, "balance", false],
] as const)(
  "for a %s booking, confirmed %s and paid with %s, the payment is in favor: %s",
  (status, was_confirmed, payment, expected) => {
    expect(
      isPaymentInFavor({
        status,
        was_confirmed,
        paid_with_balance: payment === "balance",
        pay_at_shop: payment === "shop",
      }),
    ).toBe(expected);
  },
);

it.each([
  ["", { code: null, birthday: false }],
  ["birthday", { code: null, birthday: true }],
])("reads the discount %j", (value, discount) => {
  expect(bookingSchema.parse({ ...valid, discount: value }).discount).toEqual(discount);
});

it.each([
  [{ message: "day_closed" }, "Ese día ya no está disponible"],
  [{ message: "booking_in_the_past" }, "Ese día ya no está disponible"],
  [{ message: "booking_too_far" }, "Ese día ya no está disponible"],
  [{ message: "too_many_people" }, "5 personas como máximo"],
  [{ message: "service_not_available" }, "Ese servicio ya no está disponible"],
  [{ message: "price_changed" }, "El precio de este servicio cambió"],
  [{ message: "code_not_available" }, "Ese código de descuento ya no se puede usar"],
  [{ message: "birthday_not_available" }, "El descuento de cumpleaños no está disponible"],
  [{ message: "balance_not_available" }, "Ya no tienes plata a favor"],
  [{ message: "balance_changed" }, "Tu plata a favor cambió"],
  [{ message: "too_many_pending" }, "Ya tienes 5 turnos pendientes"],
  [{ message: "unpaid_booking_pending" }, "Ya tienes un turno para pagar en el local"],
  [{ message: "receipt_required" }, "No encontramos el comprobante"],
  [{ message: "duplicate key value", code: "23505" }, "Ese comprobante ya se usó"],
  [{ message: "anything else" }, "No pudimos reservar"],
])("explains %j", (error, text) => {
  expect(bookingErrorMessage(error)).toContain(text);
});

it.each([
  ["pending", "2026-12-23", "Ese día ya pasó"],
  ["pending", "2026-12-24", "todavía no lo confirmamos"],
  ["confirmed", "2026-12-24", "para cancelarlo, escríbenos"],
] as const)("tells the customer what to do about a %s booking for %s", (status, day, text) => {
  expect(describeDay({ status, pay_at_shop: false, booking_date: day }, "2026-12-24")).toContain(
    text,
  );
});

it.each([
  ["pending", "2026-12-25"],
  ["confirmed", "2026-12-23"],
  ["cancelled", "2026-12-24"],
  ["rejected", "2026-12-23"],
] as const)("says nothing about the day of a %s booking for %s", (status, day) => {
  expect(describeDay({ status, pay_at_shop: false, booking_date: day }, "2026-12-24")).toBe("");
});

it.each([
  ["2026-12-23", "no registramos tu pago"],
  ["2026-12-24", "Es hoy: para cancelarlo, escríbenos."],
])("does not ask to write before coming to pay at the shop on %s", (day, text) => {
  const booking = { status: "pending", pay_at_shop: true } as const;
  expect(describeDay({ ...booking, booking_date: day }, "2026-12-24")).toContain(text);
  expect(describeDay({ ...booking, booking_date: "2026-12-25" }, "2026-12-24")).toBe("");
});

it("needs no receipt when it is paid at the shop", () => {
  const booking = bookingSchema.parse({ ...valid, receipt_path: "", pay_at_shop: "true" });
  expect(booking.pay_at_shop).toBe(true);
});

it("says what is missing to book", () => {
  const all = { service: true, companions: true, day: true, payment: true };
  expect(describeMissing({ ...all, service: false, day: false, payment: false })).toBe(
    "Para reservar falta: el servicio, el día y el comprobante.",
  );
  expect(describeMissing({ ...all, service: false, payment: false })).toBe(
    "Para reservar falta: el servicio y el comprobante.",
  );
  expect(describeMissing({ ...all, companions: false })).toBe(
    "Para reservar falta: el servicio de cada persona.",
  );
  expect(describeMissing({ ...all, day: false })).toBe("Para reservar falta: el día.");
  expect(describeMissing(all)).toBe("");
});

it("needs the service of each companion, up to the limit", () => {
  const parse = (companion_service_ids: string[]) =>
    bookingSchema.safeParse({ ...valid, companion_service_ids }).error?.issues[0]?.message;
  const others = (count: number) => Array.from({ length: count }, () => valid.service_id);
  expect(parse(others(MAX_PEOPLE - 1))).toBeUndefined();
  expect(parse(others(MAX_PEOPLE))).toContain("5 personas como máximo");
  expect(parse([valid.service_id, ""])).toBe("Elige el servicio de cada persona.");
});

it("names the service of everyone, first the one of the customer", () => {
  const services = { name: "Corte y barba" };
  expect(describeBooked({ services, booking_companions: [] })).toBe("Corte y barba");
  const booking_companions = [{ services: { name: "Corte" } }, { services: { name: "Barba" } }];
  expect(describeBooked({ services, booking_companions })).toBe(
    "3 personas: Corte y barba, Corte, Barba",
  );
});
