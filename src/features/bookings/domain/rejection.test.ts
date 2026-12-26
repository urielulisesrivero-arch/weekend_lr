import { expect, it } from "vitest";
import {
  MAX_REASON_LENGTH,
  OTHER_REASON,
  parseRejectionReason,
  REJECTION_REASONS,
} from "./rejection";

it.each(REJECTION_REASONS)("accepts the reason %j", (reason) => {
  expect(parseRejectionReason({ reason, other_reason: "" }).data).toBe(reason);
});

it("ignores the written reason when one of the list was chosen", () => {
  const reason = REJECTION_REASONS[0]!;
  expect(parseRejectionReason({ reason, other_reason: "Otro" }).data).toBe(reason);
});

it.each([OTHER_REASON, ""])("reads the written reason after choosing %j", (reason) => {
  const other_reason = "  Ese día\r\nno  abrimos. ";
  expect(parseRejectionReason({ reason, other_reason }).data).toBe("Ese día no abrimos.");
});

it("asks for a reason that is not empty or too long", () => {
  const message = (other_reason: string) =>
    parseRejectionReason({ reason: OTHER_REASON, other_reason }).error?.issues[0]?.message;
  expect(message(" \n ")).toContain("Elige o escribe el motivo");
  expect(message("a".repeat(MAX_REASON_LENGTH))).toBeUndefined();
  expect(message("a".repeat(MAX_REASON_LENGTH + 1))).toContain("300 caracteres");
});
