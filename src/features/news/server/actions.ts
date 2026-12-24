"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { unsubscribeTokenSchema } from "../domain/unsubscribe-token";

const TRY_AGAIN = "No pudimos guardar el cambio. Intenta de nuevo.";

export async function setOwnNews(accept: boolean): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_own_news", { p_accept: accept });
  if (error) return { message: TRY_AGAIN };
  revalidatePath("/profile");
  return { success: true };
}

/** Does not need a session: the token of the link says who it is. */
export async function unsubscribe(token: string): Promise<FormState> {
  const invalid = { message: "Este enlace no es válido. Ábrelo de nuevo desde el correo." };
  const parsed = unsubscribeTokenSchema.safeParse(token);
  if (!parsed.success) return invalid;
  const supabase = await createClient();
  const { error } = await supabase.rpc("unsubscribe_from_news", { p_token: parsed.data });
  if (error) return error.message === "invalid_token" ? invalid : { message: TRY_AGAIN };
  return { success: true, message: "Listo. Ya no vas a recibir novedades ni promociones." };
}
