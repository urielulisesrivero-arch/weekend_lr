import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmails, type EmailConfig, type SendResult } from "@/shared/lib/email";
import { writeEmail, type Message } from "../domain/message";

type Recipient = {
  delivery_id: string;
  email: string;
  full_name: string;
  unsubscribe_token: string;
};

/** Leaves time to finish the last batch before the 60 seconds that Vercel allows. */
const TIME_LIMIT_IN_MS = 30_000;

/**
 * Sends the message to everyone that `claim` returns, in batches. Returns whether it finished.
 * The database saves each person before the email goes out, so nobody gets it twice.
 */
export async function deliver(
  supabase: SupabaseClient,
  config: EmailConfig,
  message: Message,
  claim: () => PromiseLike<{ data: unknown; error: unknown }>,
) {
  const deadline = Date.now() + TIME_LIMIT_IN_MS;
  while (Date.now() < deadline) {
    const { data, error } = await claim();
    if (error) throw new Error("Could not take the recipients", { cause: error });
    const people = data as Recipient[];
    if (people.length === 0) return true;
    const results = await sendEmails(
      config,
      people.map((person) => {
        const link = `${config.siteUrl}/unsubscribe?token=${person.unsubscribe_token}`;
        const { subject, html } = writeEmail(message, person.full_name, link);
        return { to: person.email, subject, html };
      }),
    );
    const withResult = (result: SendResult) =>
      people.filter((_, index) => results[index] === result).map((person) => person.delivery_id);
    const sent = withResult("sent");
    if (sent.length > 0) {
      const saved = await supabase
        .from("news_deliveries")
        .update({ sent_at: new Date().toISOString() })
        .in("id", sent);
      if (saved.error) console.error("Could not save the sent emails", saved.error);
    }
    const refused = withResult("refused");
    if (refused.length > 0) {
      // They did not get it, so they can be taken again later.
      const released = await supabase.from("news_deliveries").delete().in("id", refused);
      if (released.error) console.error("Could not release the recipients", released.error);
    }
    if (refused.length > 0 || results.includes("unknown")) return false;
  }
  return false;
}
