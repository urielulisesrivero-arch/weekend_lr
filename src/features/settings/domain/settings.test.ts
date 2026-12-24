import { describe, expect, it } from "vitest";
import { parseMercadoPagoUrl, settingsSchema, whatsappUrl } from "./settings";

const empty = {
  transfer_alias: "",
  cvu: "",
  account_holder: "",
  mercado_pago_url: "",
  whatsapp: "",
};

describe("settingsSchema", () => {
  it("normalizes valid data", () => {
    expect(
      settingsSchema.parse({
        transfer_alias: " alias.de-prueba ",
        cvu: "00000031 00012345678907",
        account_holder: " Ana Prueba ",
        mercado_pago_url: "link.mercadopago.com.ar/prueba",
        whatsapp: "11 2345-6789",
      }),
    ).toEqual({
      transfer_alias: "alias.de-prueba",
      cvu: "0000003100012345678907",
      account_holder: "Ana Prueba",
      mercado_pago_url: "https://link.mercadopago.com.ar/prueba",
      whatsapp: "+5491123456789",
    });
  });

  it("lets any field be empty", () => {
    expect(settingsSchema.parse(empty)).toEqual(empty);
    expect(settingsSchema.parse({ ...empty, whatsapp: "  " })).toEqual(empty);
  });

  it.each([
    ["transfer_alias", "corto"],
    ["transfer_alias", "un alias con espacios"],
    ["transfer_alias", "a".repeat(21)],
    ["cvu", "0000003100012345678906"],
    ["account_holder", "a".repeat(121)],
    ["mercado_pago_url", "https://example.com"],
    ["mercado_pago_url", `https://mpago.la/${"a".repeat(300)}`],
    ["whatsapp", "15 2345-6789"],
  ])("rejects %s with value %j", (field, value) => {
    const result = settingsSchema.safeParse({ ...empty, [field]: value });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });
});

describe("parseMercadoPagoUrl", () => {
  it.each([
    ["https://mpago.la/abc123", "https://mpago.la/abc123"],
    ["http://www.mercadopago.com.ar/x", "https://www.mercadopago.com.ar/x"],
  ])("reads %s", (text, url) => {
    expect(parseMercadoPagoUrl(text)).toBe(url);
  });

  it.each([
    "javascript:alert(1)",
    "https://mercadopago.com.ar.example.com",
    "https://falsomercadopago.com.ar",
    "https://mpago.la@example.com",
    "https://ana@mpago.la/x",
    "hola mundo",
  ])("refuses %s", (text) => {
    expect(parseMercadoPagoUrl(text)).toBeNull();
  });
});

it("links to WhatsApp with digits only", () => {
  expect(whatsappUrl("+5491123456789")).toBe("https://wa.me/5491123456789");
});
