import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Deletes the receipts that no booking uses, and returns how many. The database chooses them, up to
 * a limit. The rest wait until the next day.
 */
export async function deleteUnusedReceipts(supabase: SupabaseClient): Promise<number> {
  const { data, error } = await supabase.rpc("list_unused_receipts");
  if (error) throw new Error("Could not find the unused receipts", { cause: error });
  const paths = (data as { path: string }[]).map(({ path }) => path);
  if (paths.length === 0) return 0;
  const deleted = await supabase.storage.from("receipts").remove(paths);
  if (deleted.error) {
    throw new Error("Could not delete the unused receipts", { cause: deleted.error });
  }
  return deleted.data.length;
}
