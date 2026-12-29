import { CAPTCHA_FIELD, CAPTCHA_MESSAGE } from "../domain/captcha";

/** The public key of Cloudflare Turnstile. Without it, nobody is checked. */
export const captchaSiteKey = () => process.env.TURNSTILE_SITE_KEY || undefined;

/**
 * Asks Cloudflare whether a person sent the form. Returns what to say if it is not sure. Supabase has
 * its own check for the requests that do not come from this server.
 */
export async function checkCaptcha(formData: FormData): Promise<string | undefined> {
  if (!captchaSiteKey()) return undefined;
  const response = formData.get(CAPTCHA_FIELD);
  if (typeof response !== "string" || !response) return CAPTCHA_MESSAGE;
  try {
    // The tests replace the service with a local one.
    const service = process.env.TURNSTILE_API_URL ?? "https://challenges.cloudflare.com";
    const answer = await fetch(`${service}/turnstile/v0/siteverify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: process.env.TURNSTILE_SECRET_KEY, response }),
      signal: AbortSignal.timeout(8_000),
    });
    const { success, "error-codes": codes } = await answer.json();
    if (success === true) return undefined;
    // A wrong key is here too.
    console.error("Turnstile did not accept a form", codes);
  } catch (cause) {
    console.error("Turnstile did not answer", cause);
  }
  return CAPTCHA_MESSAGE;
}
