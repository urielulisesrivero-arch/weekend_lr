import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmails, type EmailConfig } from "@/shared/lib/email";
import { writeEmail, type Message } from "../domain/message";

type Recipient = {
  delivery_id: string;
  batch_id: string;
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
    if (!people[0]) return true;
    const batchId = people[0].batch_id;
    const result = await sendEmails(
      config,
      batchId,
      people.map((person) => {
        const link = `${config.siteUrl}/unsubscribe?token=${person.unsubscribe_token}`;
        return {
          to: person.email,
          headers: { "List-Unsubscribe": `<${link}>` },
          ...writeEmail(message, person.full_name, link),
        };
      }),
    );
    if (result.status === "refused") {
      // Nobody got it, so these people can be taken again later.
      const released = await supabase.from("news_deliveries").delete().eq("batch_id", batchId);
      if (released.error) console.error("Could not release the recipients", released.error);
    }
    if (result.status !== "sent") return false;
    const sent = people.filter((_, index) => !result.failed.includes(index));
    const saved = await supabase
      .from("news_deliveries")
      .update({ sent_at: new Date().toISOString() })
      .in(
        "id",
        sent.map((person) => person.delivery_id),
      );
    if (saved.error) console.error("Could not save the sent emails", saved.error);
  }
  return false;
}
