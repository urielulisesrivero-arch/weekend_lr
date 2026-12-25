"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { createClient } from "@/shared/lib/supabase/server";
import { codeErrorMessage, type CodeChange } from "../domain/code";
import { redeemErrorMessage } from "../domain/points";
import { rewardSchema } from "../domain/reward";
import type { Reward } from "./points";

/** The database checks the person, the balance, and that the reward is still the same. */
export async function redeemReward(_previous: FormState, reward: Reward): Promise<FormState> {
  const supabase = await createClient();
  const { data: code, error } = await supabase.rpc("redeem_reward", {
    p_reward_id: reward.id,
    p_points: reward.points,
    p_discount_percent: reward.discount_percent,
  });
  revalidatePath("/points");
  if (error) return { message: redeemErrorMessage(error) };
  return {
    success: true,
    message: `Canjeaste ${reward.points} puntos. Tu código es ${code}. Elígelo al reservar un turno.`,
  };
}

/** Row-level security lets only admins change rewards. */
export async function saveReward(
  id: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = readFields(formData, ["points", "discount_percent"]);
  const parsed = rewardSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rewards")
    .update(parsed.data)
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) {
    return { message: "No pudimos guardar el beneficio. Intenta de nuevo.", values };
  }
  revalidatePath("/admin/points");
  return { success: true, message: "Guardamos los cambios." };
}

type Change = { code: string; points: number; change: CodeChange };

/** The database checks that the person is an admin, and that the code was not used. */
export async function changeCode(
  _previous: FormState,
  { code, points, change }: Change,
): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(change === "use" ? "use_redemption" : "refund_redemption", {
    p_code: code,
  });
  // Also after an error, because the customer or another admin may have used the code.
  revalidatePath("/admin/codes");
  if (error) return { message: codeErrorMessage(error) };
  return {
    success: true,
    message:
      change === "use"
        ? "Marcamos el código como usado."
        : `Devolvimos los ${points} puntos al cliente.`,
  };
}
