import { describe, expect, it } from "vitest";
import { unsubscribeTokenSchema } from "./unsubscribe-token";

describe("unsubscribeTokenSchema", () => {
  it("accepts the token of a link", () => {
    const token = "3f0c9f5e-6d0b-4a57-9a53-0d1f6a3c2b11";
    expect(unsubscribeTokenSchema.parse(token)).toBe(token);
  });

  it.each([undefined, "", "abc", ["3f0c9f5e-6d0b-4a57-9a53-0d1f6a3c2b11"]])(
    "rejects %j",
    (token) => {
      expect(unsubscribeTokenSchema.safeParse(token).success).toBe(false);
    },
  );
});
