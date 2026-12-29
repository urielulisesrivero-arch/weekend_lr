import { expect, it } from "vitest";
import { passwordSchema } from "./password";

it.each(["mandarin", "mandarina".repeat(8), `mate${"ñ".repeat(34)}`])("accepts %s", (password) => {
  expect(passwordSchema.safeParse(password).success).toBe(true);
});

// Supabase counts bytes, and letters such as ñ or á use two.
it.each(["1234567", `${"mandarina".repeat(8)}s`, `mate${"ñ".repeat(35)}`])(
  "rejects %s",
  (password) => {
    expect(passwordSchema.safeParse(password).success).toBe(false);
  },
);

it("explains how to choose a better one than the most common", () => {
  const result = passwordSchema.safeParse("Contraseña123");
  expect(result.error?.issues.map((issue) => issue.message)).toEqual([
    "Es una de las contraseñas más usadas. Prueba con tres o cuatro palabras que no tengan que ver contigo.",
  ]);
});

it("only says that a short one is short", () => {
  expect(passwordSchema.safeParse("1234567").error?.issues).toHaveLength(1);
});
