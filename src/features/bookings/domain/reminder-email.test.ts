import { describe, expect, it } from "vitest";
import { writeReminderEmail } from "./reminder-email";

const reminder = {
  full_name: " Ana <b>María</b> Pérez",
  service_name: "Corte & barba",
  companion_services: [] as string[],
  has_birthday_discount: false,
  pay_at_shop_cents: null as number | null,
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

  it("says that the day can still be changed", () => {
    expect(write().html).toContain("también puedes pasarlo a otro día");
  });

  it("says how much to pay at the shop, and does not promise money in favor", () => {
    expect(write().html).toContain("El pago queda a tu favor");
    expect(write().html).not.toContain("en el local");
    const { html } = write({ pay_at_shop_cents: 1500000 });
    expect(html).toContain("Pagas $15.000 en el local.");
    expect(html).toContain("Los turnos pagados por transferencia tienen prioridad.");
    expect(html).not.toContain("a tu favor");
  });

  it("names the service of everyone who comes", () => {
    expect(write({ companion_services: ["Corte", "Barba"] }).html).toContain(
      "(3 personas: Corte &#38; barba, Corte, Barba)",
    );
  });

  it("asks for the DNI only with the birthday discount", () => {
    expect(write().html).not.toContain("DNI");
    expect(write({ has_birthday_discount: true }).html).toContain("trae tu DNI físico");
  });
});
