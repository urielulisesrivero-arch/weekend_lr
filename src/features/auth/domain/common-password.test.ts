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
  "Aa123456",
  "Aa@123456",
  "1234567a",
  "12345678910",
  "123654789",
  "qwer1234",
  "pass1111",
  "Pass@123",
  "Pass@12345",
  "password123456",
  "barcelona",
  "boca juniors",
  "Boca-Juniors 1905",
  "contraseña segura",
  "te amo mucho",
  "25051990",
  "19900525",
  "25/05/1990",
  "25-5-1990",
  "25.05.90",
  "1990 05 25",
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
  "45051990",
  "25139990",
  "river 48 29 17",
  "boca de lobo gris",
  "nací el 25/05/1990",
  "4839201746 love",
  "82#91!40%37 river",
  "привет angel мир",
  "ñx!%&=?1",
  "#&!%*+=?7river",
  "собака дом 54321 лес",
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

it("does not take long to answer about a text that nobody would write", () => {
  const start = performance.now();
  isCommonPassword(`a${"1".repeat(200_000)}a`);
  expect(performance.now() - start).toBeLessThan(500);
});
