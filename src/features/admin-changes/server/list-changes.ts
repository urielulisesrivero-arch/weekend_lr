import { createClient } from "@/shared/lib/supabase/server";
import type { AdminChange } from "../domain/change";

export type SavedAdminChange = AdminChange & {
  id: string;
  changed_at: string;
  /** Null when it was made in Supabase, or when that account no longer exists. */
  admin: { full_name: string } | null;
  account: { full_name: string } | null;
};

const PAGE_SIZE = 50;

/** One page of what the admins changed, newest first. Row-level security returns it only to admins. */
export async function listAdminChanges(page: number) {
  const supabase = await createClient();
  const first = (page - 1) * PAGE_SIZE;
  const { data, error } = await supabase
    .from("admin_changes")
    .select(
      `id, changed_at, item, action, item_name, field, old_value, new_value,
       admin:profiles!admin_changes_changed_by_fkey(full_name),
       account:profiles!admin_changes_account_id_fkey(full_name)`,
    )
    .order("changed_at", { ascending: false })
    .order("id")
    // One more than the page, to know whether there is another one.
    .range(first, first + PAGE_SIZE)
    .overrideTypes<SavedAdminChange[], { merge: false }>();
  if (error) throw new Error("Could not load the changes of the admins", { cause: error });
  return { hasMore: data.length > PAGE_SIZE, changes: data.slice(0, PAGE_SIZE) };
}
