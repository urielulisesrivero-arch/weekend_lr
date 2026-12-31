import { describe, expect, it } from "vitest";
import {
  writeRescheduledEmail,
  writeStatusEmail,
  type BookingToNotify,
  type NotifiedStatus,
} from "./status-email";

const booking: BookingToNotify = {
  booking_date: "2026-12-24",
  birthday_year: null,
  paid_with_balance: false,
  pay_at_shop: false,
  was_confirmed: false,
  rejection_reason: null,
  services: { name: "Corte" },
  booking_companions: [],
  customer: { full_name: " Ana María Pérez" },
};
const write = (
  status: NotifiedStatus,
  changes: Partial<BookingToNotify> = {},
  today = "2026-12-20",
) => writeStatusEmail({ ...booking, ...changes }, status, "https://example.com", today);
const IN_FAVOR = "El pago quedó a tu favor.";

describe("the email about a booking", () => {
  it.each([
    ["confirmed", "confirmado", "Confirmamos"],
    ["rejected", "rechazado", "Rechazamos"],
    ["cancelled", "cancelado", "Cancelamos"],
  ] as const)("says that it was %s", (status, subject, verb) => {
    const email = write(status);
    expect(email.subject).toBe(`Tu turno del jueves 24/12/2026 fue ${subject}`);
    expect(email.html).toContain("<p>Hola, Ana:</p>");
    expect(email.html).toContain(`<p>${verb} tu turno del jueves 24/12/2026 (Corte).</p>`);
    expect(email.html).toContain('href="https://example.com/bookings"');
    expect(email.html).not.toContain("Motivo");
    expect(email.html).not.toContain(IN_FAVOR);
  });

  it("has the reason of a rejection as text, not as HTML", () => {
    const { html } = write("rejected", { rejection_reason: "No <b>llegó</b> el dinero." });
    expect(html).toContain("<p>Motivo: No &#60;b&#62;llegó&#60;/b&#62; el dinero.</p>");
  });

  it("says when the payment is in favor of the customer", () => {
    expect(write("cancelled", { was_confirmed: true }).html).toContain(IN_FAVOR);
    expect(write("rejected", { paid_with_balance: true }).html).toContain(IN_FAVOR);
    expect(write("confirmed", { paid_with_balance: true }).html).not.toContain(IN_FAVOR);
  });

  it("gives the address only when the customer is still expected", () => {
    expect(write("confirmed", {}, "2026-12-24").html).toContain("Te esperamos en Oncativo");
    expect(write("confirmed", {}, "2026-12-25").html).not.toContain("Te esperamos");
    expect(write("cancelled").html).not.toContain("Te esperamos");
  });

  it("reminds of the ID for the birthday discount", () => {
    expect(write("confirmed", { birthday_year: 2026 }).html).toContain("trae tu DNI físico");
    expect(write("rejected", { birthday_year: 2026 }).html).not.toContain("DNI");
  });

  it("says both days when an admin passes it to another one", () => {
    const { subject, html } = writeRescheduledEmail(
      { ...booking, moves: 0 },
      "2026-12-22",
      "https://example.com",
      "2026-12-23",
    );
    expect(subject).toBe("Tu turno pasó al jueves 24/12/2026");
    expect(html).toContain("Antes: martes 22/12/2026. Ahora: jueves 24/12/2026.");
    expect(html).toContain("No tienes que pagar de nuevo");
    expect(html).not.toContain("DNI");
  });

  it("offers to change the new day only while the customer can do it", () => {
    const write = (changes: object = {}, today = "2026-12-23") =>
      writeRescheduledEmail(
        { ...booking, moves: 0, ...changes },
        "2026-12-22",
        "https://example.com",
        today,
      ).html;
    const offer = "puedes cambiarlo";
    expect(write()).toContain(offer);
    expect(write()).toContain("WhatsApp");
    // On its day, after 3 changes, or with a discount that few days have.
    for (const html of [
      write({}, "2026-12-24"),
      write({ moves: 3 }),
      write({ birthday_year: 2026 }),
    ]) {
      expect(html).not.toContain(offer);
      expect(html).toContain("escríbenos por WhatsApp");
    }
  });
});
