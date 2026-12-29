import { expect, it } from "vitest";
import { describeRepeatedReceipt, type RepeatedReceipt } from "./repeated-receipt";

const other: RepeatedReceipt = {
  booking_date: "2026-12-24",
  status: "confirmed",
  full_name: "Ana Prueba",
};

it("says in which booking the receipt was used", () => {
  expect(describeRepeatedReceipt([other])).toContain(
    "se usó en otro turno: el de Ana Prueba del jueves 24/12/2026 (confirmado). Antes de confirmar",
  );
});

it("names three bookings, and counts the rest", () => {
  const cancelled: RepeatedReceipt = { ...other, status: "cancelled", full_name: "Eva Prueba" };
  expect(describeRepeatedReceipt([other, cancelled])).toContain(
    "en otros turnos: el de Ana Prueba del jueves 24/12/2026 (confirmado) y el de Eva Prueba del jueves 24/12/2026 (cancelado).",
  );
  const many = describeRepeatedReceipt([other, other, other, cancelled, cancelled]);
  expect(many).toContain("y 2 más.");
  expect(many).not.toContain("Eva");
});
