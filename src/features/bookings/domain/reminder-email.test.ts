import { describe, expect, it } from "vitest";
import { writeReminderEmail } from "./reminder-email";

const reminder = {
  full_name: " Ana <b>María</b> Pérez",
  service_name: "Corte & barba",
  has_birthday_discount: false,
};
const write = (changes: Partial<typeof reminder> = {}) =>
  writeReminderEmail(
    { ...reminder, ...changes },
    "2026-12-29",
    "de 10:30 a 13:30 y de 17:00 a 22:00",
    "https://example.com",
  );

describe("the reminder of a booking", () => {
  it("says when, where, and what", () => {
    const { subject, html } = write();
    expect(subject).toBe("Tu turno es mañana, martes 29/12/2026");
    expect(html).toContain("<p>Hola, Ana:</p>");
    expect(html).toContain("mañana, martes 29/12/2026 (Corte &#38; barba)");
    expect(html).toContain("de 10:30 a 13:30 y de 17:00 a 22:00");
    expect(html).toContain("Oncativo 2417");
  });

  it("says that today is the last day to cancel, with a link", () => {
    const { html } = write();
    expect(html).toContain("hoy es el último día para cancelarlo");
    expect(html).toContain('href="https://example.com/bookings"');
  });

  it("asks for the DNI only with the birthday discount", () => {
    expect(write().html).not.toContain("DNI");
    expect(write({ has_birthday_discount: true }).html).toContain("trae tu DNI físico");
  });
});
