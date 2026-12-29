import { describe, expect, it } from "vitest";
import { describeChange, listChanges, writeChangesEmail, type SettingsChange } from "./changes";
import type { ShopSettings } from "./settings";

const before: ShopSettings = {
  transfer_alias: "alias.viejo",
  cvu: "",
  account_holder: "Ana Prueba",
  mercado_pago_url: "",
  whatsapp: "+5491123456789",
};
const alias: SettingsChange = {
  field: "transfer_alias",
  old_value: "alias.viejo",
  new_value: "alias.nuevo",
};

describe("the changes of the settings", () => {
  it("are only the fields with another value", () => {
    expect(listChanges(before, before)).toEqual([]);
    expect(
      listChanges(before, { ...before, transfer_alias: "alias.nuevo", account_holder: "" }),
    ).toEqual([alias, { field: "account_holder", old_value: "Ana Prueba", new_value: "" }]);
  });

  it("say what each one was and is", () => {
    expect(describeChange(alias)).toBe("Alias: antes alias.viejo, ahora alias.nuevo");
    expect(describeChange({ field: "cvu", old_value: "", new_value: "123" })).toBe(
      "CVU: antes vacío, ahora 123",
    );
    expect(describeChange({ field: "whatsapp", old_value: "+5491123456789", new_value: "" })).toBe(
      "WhatsApp: antes +54 9 11 2345 6789, ahora vacío",
    );
  });
});

describe("the email about a change", () => {
  it("says who made it and what changed, as text", () => {
    const { subject, html } = writeChangesEmail(
      "Ana <b>",
      [alias, { field: "account_holder", old_value: "", new_value: "<i>Otra</i>" }],
      "https://example.com",
    );
    expect(subject).toBe("Cambiaron los datos de pago o contacto");
    expect(html).toContain("Ana &#60;b&#62; cambió");
    expect(html).toContain("Alias: antes alias.viejo, ahora alias.nuevo");
    expect(html).toContain("ahora &#60;i&#62;Otra&#60;/i&#62;");
    expect(html).toContain('href="https://example.com/admin/settings"');
  });
});
