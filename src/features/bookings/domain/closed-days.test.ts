import { describe, expect, it } from "vitest";
import { closingToken, closingWarning, writeClosedDayEmail } from "./closed-days";

const booking = {
  id: "a",
  booking_date: "2026-12-24",
  status: "confirmed" as const,
  paid_with_balance: false,
  pay_at_shop: false,
  moves: 0,
  services: { name: "Corte" },
  booking_companions: [],
  customer: { full_name: "Ana Pérez", phone: "+5491123456789", email: "ana@example.com" },
};
const pending = { ...booking, id: "b", status: "pending" as const };

describe("the warning before closing", () => {
  it("counts the bookings of each kind", () => {
    expect(closingWarning([booking])).toContain("Hay 1 turno (1 confirmado) que quedaría en");
    expect(closingWarning([booking, pending, { ...pending, id: "c" }])).toContain(
      "Hay 3 turnos (1 confirmado y 2 pendientes)",
    );
  });

  it("names each day once", () => {
    const friday = { ...pending, booking_date: "2026-12-25" };
    expect(closingWarning([booking, pending, friday])).toContain(
      "jueves 24/12/2026 y viernes 25/12/2026",
    );
  });

  it("is accepted only for the bookings that the admin saw, in any order", () => {
    expect(closingToken([booking, pending])).toBe(closingToken([pending, booking]));
    expect(closingToken([booking])).not.toBe(closingToken([booking, pending]));
  });
});

describe("the email about a closed day", () => {
  const write = (changes: object = {}, today = "2026-12-20") =>
    writeClosedDayEmail({ ...booking, ...changes }, "https://example.com", today);

  it("says which day is closed and what to do", () => {
    const { subject, html } = write();
    expect(subject).toBe("El jueves 24/12/2026 vamos a estar cerrados");
    expect(html).toContain("<p>Hola, Ana:</p>");
    expect(html).toContain("no podremos atender tu turno (Corte)");
    expect(html).toContain("Escríbenos por WhatsApp");
    expect(html).toContain('href="https://example.com/bookings"');
  });

  it("offers to change the day only while the customer can do it", () => {
    const offer = "Puedes pasarlo a otro día";
    expect(write().html).toContain(offer);
    expect(write({ status: "pending" }).html).toContain(offer);
    expect(write({ moves: 3 }).html).not.toContain(offer);
    expect(write({ moves: 3 }).html).toContain("Escríbenos por WhatsApp");
    expect(write({}, "2026-12-24").html).not.toContain(offer);
  });

  it("offers to cancel only when the payment stays in favor of the customer", () => {
    const offer = "el pago queda a tu favor";
    expect(write().html).toContain(offer);
    expect(write({ status: "pending", paid_with_balance: true }).html).toContain(offer);
    expect(write({ status: "pending" }).html).not.toContain(offer);
    expect(write({ status: "pending" }).html).toContain("no canceles el turno");
    const unpaid = write({ status: "pending", pay_at_shop: true }).html;
    expect(unpaid).toContain("Si prefieres, cancélalo");
    expect(unpaid).not.toContain(offer);
    expect(unpaid).not.toContain("no confirmamos tu pago");
    // On the same day, customers cannot cancel.
    expect(write({}, "2026-12-24").html).not.toContain("Mis turnos&#34;");
    expect(write({ status: "pending" }, "2026-12-24").html).not.toContain("no canceles");
  });
});
