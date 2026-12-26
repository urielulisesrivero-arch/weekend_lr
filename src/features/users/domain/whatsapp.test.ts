import { expect, it } from "vitest";
import { whatsappUrl } from "./whatsapp";

it("links to WhatsApp with digits only", () => {
  expect(whatsappUrl("+5491123456789")).toBe("https://wa.me/5491123456789");
});

it("keeps every character of the message", () => {
  const message = "Corte & barba #1, ¿el día + tarde?";
  const url = new URL(whatsappUrl("+5491123456789", message));
  expect(url.pathname).toBe("/5491123456789");
  expect([...url.searchParams]).toEqual([["text", message]]);
  expect(url.hash).toBe("");
});
