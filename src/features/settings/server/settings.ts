import { cache } from "react";
import { createClient } from "@/shared/lib/supabase/server";
import type { ShopSettings } from "../domain/settings";

/** Everything, including the payment details. Needs a signed-in person. */
export async function getSettings() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_settings")
    .select("transfer_alias, cvu, account_holder, mercado_pago_url, whatsapp")
    .single<ShopSettings>();
  if (error) throw new Error("Could not load the settings", { cause: error });
  return data;
}

/** The WhatsApp number, or an empty string. Visitors can read it too. Read once per request. */
export const getWhatsapp = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shop_settings")
    .select("whatsapp")
    .single<Pick<ShopSettings, "whatsapp">>();
  if (error) throw new Error("Could not load the WhatsApp number", { cause: error });
  return data.whatsapp;
});
