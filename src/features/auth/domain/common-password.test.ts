import { expect, it } from "vitest";
import { isCommonPassword, isFromEmail } from "./common-password";

it.each([
  "12345678",
  "123456789",
  "1234567890",
  "87654321",
  "11111111",
  "12121212",
  "abcabcabc",
  "20002000",
  "abcdefgh",
  "qwertyuiop",
  "asdfghjklñ",
  "1q2w3e4r",
  "1qaz2wsx",
  "password",
  "Password1",
  "P@ssw0rd",
  "passw0rd123",
  "contraseña",
  "Contraseña123!",
  "hola1234",
  "qwerty123",
  "iloveyou",
  "teamo123",
  "argentina",
  "Argentina2022",
  "bocajuniors",
  "river1901",
  "barberia1",
  "weekend2026",
])("finds %s", (password) => {
  expect(isCommonPassword(password)).toBe(true);
});

it.each([
  "clave-de-prueba",
  "tres mates y un tereré",
  "argentina-mate-lluvia",
  "holagato1234",
  "k7Qm2xVb",
  "19283746",
  "ñ".repeat(4) + "mandarina",
])("accepts %s", (password) => {
  expect(isCommonPassword(password)).toBe(false);
});

it.each(["ana.paz@example.com", "ANA.PAZ@example.com", "ana.paz", " ana.paz "])(
  "finds that %s comes from the email",
  (password) => {
    expect(isFromEmail(password, "ana.paz@example.com")).toBe(true);
  },
);

it("accepts a password that only has a part of the email", () => {
  expect(isFromEmail("ana.paz toma mate", "ana.paz@example.com")).toBe(false);
});
