import { expect, it } from "vitest";
import { passwordSchema } from "./password";

it.each(["12345678", "ñ".repeat(36), "a".repeat(72)])("accepts %s", (password) => {
  expect(passwordSchema.safeParse(password).success).toBe(true);
});

// Supabase counts bytes, and letters such as ñ or á use two.
it.each(["1234567", "ñ".repeat(37), "a".repeat(73)])("rejects %s", (password) => {
  expect(passwordSchema.safeParse(password).success).toBe(false);
});
