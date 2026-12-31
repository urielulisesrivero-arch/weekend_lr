import { expect, it } from "vitest";
import { NAMED_BOOKINGS, writeUnansweredEmail } from "./unanswered-email";

const TODAY = "2026-12-24";
const booking = (booking_date: string, full_name = "Ana <b>") => ({
  booking_date,
  services: { name: "Corte" },
  booking_companions: [],
  customer: { full_name },
});
const write = (bookings: ReturnType<typeof booking>[], total = bookings.length) =>
  writeUnansweredEmail(bookings, total, "https://example.com", TODAY);

it("names each booking with its day, and links to the panel", () => {
  const { subject, html } = write([booking("2026-12-22"), booking(TODAY, "Rosa")]);
  expect(subject).toBe("Falta confirmar 2 turnos");
  expect(html).toContain("Ana &#60;b&#62; (Corte): el martes 22/12/2026, que ya pasó.");
  expect(html).toContain("Rosa (Corte): hoy.");
  expect(html).toContain('href="https://example.com/admin/bookings"');
  expect(html).not.toContain(" más.");
});

it("speaks of one booking, and says how many it does not name", () => {
  expect(write([booking(TODAY)]).subject).toBe("Falta confirmar 1 turno");
  expect(write([booking(TODAY)]).html).toContain("Llegó el día de este turno");
  const many = Array.from({ length: NAMED_BOOKINGS + 1 }, (_, i) => booking(TODAY, `Persona ${i}`));
  const { html } = write(many, 25);
  expect(html).toContain("Y 15 más.");
  expect(html).not.toContain(`Persona ${NAMED_BOOKINGS} `);
});
