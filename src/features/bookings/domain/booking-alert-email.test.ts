import { expect, it } from "vitest";
import {
  writeCancelledBookingEmail,
  writeMovedBookingEmail,
  writeNewBookingEmail,
} from "./booking-alert-email";

const booking = {
  booking_date: "2026-12-24",
  price_cents: 1500000,
  paid_with_balance: false,
  pay_at_shop: false,
  point_movements: [] as { kind: string }[],
  services: { name: "Corte" },
  booking_companions: [],
  customer: { full_name: "Ana <b>Pérez</b>" },
};

it("tells the admin who booked, the day, the service, and where to answer", () => {
  const { subject, html } = writeNewBookingEmail(booking, "https://example.com");
  expect(subject).toBe("Turno nuevo: jueves 24/12/2026");
  expect(html).toContain("Ana &#60;b&#62;Pérez&#60;/b&#62; reservó un turno");
  expect(html).toContain("jueves 24/12/2026 (Corte)");
  expect(html).toContain("Revisa el comprobante");
  expect(html).toContain('href="https://example.com/admin/bookings"');
});

it("does not ask for the receipt of a booking paid with the balance", () => {
  const { html } = writeNewBookingEmail({ ...booking, paid_with_balance: true }, "https://a.com");
  expect(html).not.toContain("Revisa el comprobante");
  expect(html).toContain("Lo pagó con su plata a favor");
});

it("tells the admin who cancelled, the day, and the service", () => {
  const { subject, html } = writeCancelledBookingEmail(booking, "https://example.com");
  expect(subject).toBe("Turno cancelado: jueves 24/12/2026");
  expect(html).toContain("Ana &#60;b&#62;Pérez&#60;/b&#62; canceló su turno");
  expect(html).toContain("jueves 24/12/2026 (Corte)");
  expect(html).toContain("Todavía estaba pendiente.");
  expect(html).not.toContain("a su favor");
  expect(html).toContain('href="https://example.com/admin/bookings?view=history"');
});

it("says when the booking was confirmed, and when the payment stays in favor", () => {
  const write = (changes: Partial<typeof booking>) =>
    writeCancelledBookingEmail({ ...booking, ...changes }, "https://example.com").html;
  const confirmed = write({ point_movements: [{ kind: "booking_earned" }] });
  expect(confirmed).toContain("Ya estaba confirmado");
  expect(confirmed).toContain("El pago quedó a su favor.");
  expect(write({ paid_with_balance: true })).toContain("El pago quedó a su favor.");
});

it("tells the admin the day before and after a change, and what is left to do", () => {
  const write = (changes: Partial<typeof booking>) =>
    writeMovedBookingEmail({ ...booking, ...changes }, "2026-12-23", "https://example.com");
  const { subject, html } = write({});
  expect(subject).toBe("Turno cambiado: jueves 24/12/2026");
  expect(html).toContain("Antes: miércoles 23/12/2026. Ahora: jueves 24/12/2026.");
  expect(html).toContain("Revisa el comprobante");
  expect(html).toContain('href="https://example.com/admin/bookings"');
  const confirmed = write({ point_movements: [{ kind: "booking_earned" }] }).html;
  expect(confirmed).toContain("Ya estaba confirmado, y sigue así.");
  expect(confirmed).toContain('href="https://example.com/admin/bookings?view=upcoming"');
  expect(write({ pay_at_shop: true }).html).toContain("Paga $15.000 en el local.");
});

it("says how much to collect when the customer pays at the shop, and links to that list", () => {
  const unpaid = { ...booking, pay_at_shop: true };
  const { html } = writeNewBookingEmail(unpaid, "https://example.com");
  expect(html).toContain("Paga $15.000 en el local.");
  expect(html).not.toContain("Revisa el comprobante");
  expect(html).toContain('href="https://example.com/admin/bookings?view=upcoming"');
  const cancelled = writeCancelledBookingEmail(unpaid, "https://example.com").html;
  expect(cancelled).toContain("Iba a pagar en el local");
  expect(cancelled).not.toContain("a su favor");
});

it("names the service of everyone who comes", () => {
  const family = {
    ...booking,
    services: { name: "Corte y barba" },
    booking_companions: [{ services: { name: "Corte" } }],
  };
  const { html } = writeNewBookingEmail(family, "https://example.com");
  expect(html).toContain("jueves 24/12/2026 (2 personas: Corte y barba, Corte)");
});
