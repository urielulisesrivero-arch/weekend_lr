import { createClient } from "@/shared/lib/supabase/server";
import type { DeliveryCount, Message } from "../domain/message";

export type NewsMessage = Message & DeliveryCount & { id: string; created_at: string };

/** The latest ones first. The database returns them only to admins. */
export async function listNewsMessages(): Promise<NewsMessage[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_news_messages");
  if (error) throw new Error("Could not load the messages", { cause: error });
  return data;
}

export async function countNewsRecipients(): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("count_news_recipients");
  if (error) throw new Error("Could not count the recipients", { cause: error });
  return data;
}
