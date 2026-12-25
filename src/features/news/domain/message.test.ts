import { describe, expect, it } from "vitest";
import { birthdayMessage, describeDelivery, messageSchema, sendLabel, writeEmail } from "./message";

const LINK = "https://example.com/unsubscribe?token=abc";

describe("the message of the admin", () => {
  it("keeps the line breaks and drops the spaces around", () => {
    expect(messageSchema.parse({ subject: " Hola ", body: " Uno\r\n\r\nDos " })).toEqual({
      subject: "Hola",
      body: "Uno\n\nDos",
    });
  });

  it.each([
    { subject: " ", body: "Hola" },
    { subject: "Hola", body: " \r\n " },
    { subject: "a".repeat(151), body: "Hola" },
    { subject: "Hola", body: "a".repeat(5001) },
  ])("refuses empty or long texts", (values) => {
    expect(messageSchema.safeParse(values).success).toBe(false);
  });

  it("counts each line break once, like the browser does", () => {
    const body = `${"a\r\n".repeat(2499)}ab`;
    expect(messageSchema.safeParse({ subject: "Hola", body }).success).toBe(true);
  });
});

describe("the email", () => {
  it("has the first name, wherever the admin writes it", () => {
    const message = { subject: "Hola {nombre}", body: "{Nombre}, { nombre }" };
    const email = writeEmail(message, "  Ana María Pérez", LINK);
    expect(email.subject).toBe("Hola Ana");
    expect(email.text).toContain("Ana, Ana");
  });

  it("uses the name as it is, with special characters", () => {
    const email = writeEmail({ subject: "{nombre}", body: "{nombre}" }, "$&<b>{nombre} X", LINK);
    expect(email.subject).toBe("$&<b>{nombre}");
    expect(email.html).not.toContain("<b>");
  });

  it("shows the text of the admin as text, not as HTML", () => {
    const { html } = writeEmail(
      { subject: "Hola", body: `<script>alert("x")</script>\nDos\n\nTres` },
      "Ana",
      LINK,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain("&#60;script&#62;");
    expect(html).toContain("<br>Dos</p>\n<p>Tres</p>");
  });

  it("has the link to unsubscribe in both versions", () => {
    const email = writeEmail(birthdayMessage("https://example.com"), "Ana Paz", LINK);
    expect(email.text).toContain(LINK);
    expect(email.html).toContain(`href="${LINK}"`);
  });

  it("greets on the birthday with the discount", () => {
    const email = writeEmail(birthdayMessage("https://example.com"), "Ana Paz", LINK);
    expect(email.subject).toBe("¡Feliz cumpleaños, Ana!");
    expect(email.text).toContain("50% de descuento");
    expect(email.text).toContain("https://example.com/bookings/new");
  });
});

it.each([
  [{ sent: 1, unconfirmed: 0, pending: 0 }, "Enviado a 1 persona."],
  [
    { sent: 50, unconfirmed: 0, pending: 12 },
    "Enviado a 50 personas. Falta enviarlo a 12 personas.",
  ],
  [
    { sent: 0, unconfirmed: 1, pending: 0 },
    "Enviado a 0 personas. No pudimos confirmar el envío a 1 persona. No lo repetimos, porque quizás ya les llegó.",
  ],
])("describes %j", (count, text) => {
  expect(describeDelivery(count)).toBe(text);
});

it("says how many people get the message", () => {
  expect(sendLabel(1)).toBe("Enviar a 1 persona");
  expect(sendLabel(2)).toBe("Enviar a 2 personas");
});
