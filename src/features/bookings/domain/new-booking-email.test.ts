import { expect, it } from "vitest";
import { writeNewBookingEmail } from "./new-booking-email";

const booking = {
  booking_date: "2026-12-24",
  paid_with_balance: false,
  services: { name: "Corte" },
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
