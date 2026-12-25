export type Email = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
};

/** Null until the email service is set up. The README explains each variable. */
export function emailConfig() {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const siteUrl = process.env.SITE_URL?.replace(/\/+$/, "");
  if (!key || !from || !siteUrl) return null;
  // The tests replace the service with a local one.
  return { key, from, siteUrl, apiUrl: process.env.EMAIL_API_URL ?? "https://api.resend.com" };
}
export type EmailConfig = NonNullable<ReturnType<typeof emailConfig>>;

/**
 * `refused` means that no email was sent. `unknown` means that some may have been sent.
 * `failed` has the positions of the emails that the service did not take.
 */
export type SendResult =
  | { status: "sent"; failed: number[] }
  | { status: "refused" }
  | { status: "unknown" };

const TIMEOUT_IN_MS = 10_000;

/** Sends up to 100 emails, each one to a single person. The id stops a retry from repeating them. */
export async function sendEmails(
  config: EmailConfig,
  id: string,
  emails: Email[],
): Promise<SendResult> {
  const request = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": id,
      // One wrong address does not stop the others.
      "x-batch-validation": "permissive",
    },
    body: JSON.stringify(emails.map((email) => ({ from: config.from, ...email }))),
  };
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(`${config.apiUrl}/emails/batch`, {
        ...request,
        signal: AbortSignal.timeout(TIMEOUT_IN_MS),
      });
      if (response.ok) {
        const { errors = [] } = (await response.json()) as { errors?: { index: number }[] };
        return { status: "sent", failed: errors.map((error) => error.index) };
      }
      console.error("The email service answered", response.status);
      // 409 means that it already has a request with this id. After a first attempt without an
      // answer, a refusal says nothing about that attempt.
      if (attempt === 1 && response.status < 500 && response.status !== 409) {
        return { status: "refused" };
      }
    } catch (error) {
      console.error("The email service did not answer", error);
    }
  }
  return { status: "unknown" };
}
