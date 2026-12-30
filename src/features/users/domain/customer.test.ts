import { expect, it } from "vitest";
import { customerSchema } from "./customer";

const parse = (values: object) =>
  customerSchema.safeParse({ fullName: "Rosa Prueba", phone: "", birthDate: "", ...values });

it("needs only the name", () => {
  expect(parse({}).data).toEqual({ fullName: "Rosa Prueba", phone: null, birthDate: null });
});

it("checks the phone and the birth date when there are any", () => {
  expect(parse({ phone: "380 412-3456", birthDate: "1950-03-01" }).data).toEqual({
    fullName: "Rosa Prueba",
    phone: "+5493804123456",
    birthDate: "1950-03-01",
  });
  expect(parse({ phone: "12" }).error?.issues[0]?.message).toContain("no es válido");
  expect(parse({ birthDate: "2999-01-01" }).error?.issues[0]?.message).toContain("Revisa la fecha");
});

it("asks for the last name", () => {
  expect(parse({ fullName: "Rosa" }).error?.issues.map(({ message }) => message)).toEqual([
    "Ingresa el nombre y el apellido.",
  ]);
});
