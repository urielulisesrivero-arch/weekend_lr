import { describe, expect, it } from "vitest";
import { registrationSchema } from "./registration";

const valid = {
  fullName: "Ana Prueba",
  phone: "11 2345-6789",
  email: "Ana@Example.com",
  birthDate: "2000-05-20",
  password: "clave-de-prueba",
};

describe("registrationSchema", () => {
  it("normalizes valid data", () => {
    expect(registrationSchema.parse(valid)).toEqual({
      ...valid,
      phone: "+5491123456789",
      email: "ana@example.com",
    });
  });

  it.each([
    ["fullName", "Ana"],
    ["phone", "12345"],
    ["email", "ana"],
    ["birthDate", ""],
    ["birthDate", "2999-01-01"],
    ["birthDate", "2001-02-30"],
    ["password", "corta"],
    ["password", "Password1"],
    ["password", "ana@example.com"],
  ])("rejects %s with value %j", (field, value) => {
    const result = registrationSchema.safeParse({ ...valid, [field]: value });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });
});
