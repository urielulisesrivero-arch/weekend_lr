export type Email = { to: string; subject: string; html: string };

/** Null until the email service is set up. The README explains each variable. */
export function emailConfig(sentFrom = process.env.EMAIL_FROM) {
  const key = process.env.BREVO_API_KEY;
  const from = sentFrom?.trim();
  const siteUrl = process.env.SITE_URL?.replace(/\/+$/, "");
  if (!key || !from || !siteUrl) return null;
  const [, name, email] = /^(.+?)\s*<(.+)>$/.exec(from) ?? [];
  const sender: { name?: string; email: string } = email ? { name, email } : { email: from };
  // The tests replace the service with a local one.
  return { key, sender, siteUrl, apiUrl: process.env.EMAIL_API_URL ?? "https://api.brevo.com" };
}
export type EmailConfig = NonNullable<ReturnType<typeof emailConfig>>;

/**
 * `refused` means that the email was not sent, and can be sent later. `invalid` means that the
 * address is wrong. `unknown` means that it may have been sent.
 */
export type SendResult = "sent" | "refused" | "invalid" | "unknown";

const REQUEST_LIMIT_IN_MS = 8_000;
/** After this time no more requests start. */
const TIME_LIMIT_IN_MS = 15_000;
const REQUESTS_AT_ONCE = 10;

async function sendEmail(config: EmailConfig, { to, subject, html }: Email): Promise<SendResult> {
  try {
    const response = await fetch(`${config.apiUrl}/v3/smtp/email`, {
      method: "POST",
      headers: { "api-key": config.key, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: config.sender,
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(REQUEST_LIMIT_IN_MS),
    });
    if (response.ok) return "sent";
    const { code } = (await response.json().catch(() => ({}))) as { code?: string };
    console.error("The email service answered", response.status, code);
    if (response.status >= 500) return "unknown";
    return response.status === 400 && code === "invalid_parameter" ? "invalid" : "refused";
  } catch (error) {
    console.error("The email service did not answer", error);
    return "unknown";
  }
}

/**
 * Sends each email in its own request, so there is a clear result for each person when the daily
 * limit is over in the middle. Nothing is tried twice, because that could repeat an email.
 */
export async function sendEmails(config: EmailConfig, emails: Email[]): Promise<SendResult[]> {
  const start = Date.now();
  const results: SendResult[] = [];
  while (results.length < emails.length && Date.now() - start < TIME_LIMIT_IN_MS) {
    const next = emails.slice(results.length, results.length + REQUESTS_AT_ONCE);
    results.push(...(await Promise.all(next.map((email) => sendEmail(config, email)))));
    if (!results.includes("sent")) {
      // When no address works, the problem is another one, such as the sender.
      return emails.map((_, index) => (results[index] === "unknown" ? "unknown" : "refused"));
    }
    if (results.includes("refused") || results.includes("unknown")) break;
  }
  return emails.map((_, index) => results[index] ?? "refused");
}
