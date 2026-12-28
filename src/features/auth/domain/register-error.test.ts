import { expect, it } from "vitest";
import { registerErrorMessage } from "./register-error";

it.each(["user_already_exists", "email_exists"])("suggests signing in after %s", (code) => {
  expect(registerErrorMessage(code)).toContain("inicia sesión");
});

// Supabase answers "unexpected_failure" when the email service refuses the code.
it.each(["unexpected_failure", undefined])(
  "does not say that there is an account after %s",
  (code) => {
    const message = registerErrorMessage(code);
    expect(message).toContain("Intenta de nuevo en unos minutos");
    expect(message).not.toContain("inicia sesión");
  },
);

it("asks to wait when a code was sent a moment ago", () => {
  expect(registerErrorMessage("over_email_send_rate_limit")).toContain("Espera unos minutos");
});

it("asks to wait after too many attempts", () => {
  expect(registerErrorMessage("over_request_rate_limit")).toContain("Espera unos minutos");
});
