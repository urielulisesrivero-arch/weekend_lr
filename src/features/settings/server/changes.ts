import { emailConfig, sendEmails } from "@/shared/lib/email";
import { createClient } from "@/shared/lib/supabase/server";
import { writeChangesEmail, type SettingsChange } from "../domain/changes";

export type SavedChange = SettingsChange & {
  id: string;
  changed_at: string;
  /** Null when it was made in Supabase, or when that account no longer exists. */
  admin: { full_name: string } | null;
};

/** How many changes the panel shows. The database keeps all of them. */
export const CHANGES_SHOWN = 50;

/** The latest changes, newest first. Only for admins. */
export async function listSettingsChanges() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("settings_changes")
    .select("id, changed_at, field, old_value, new_value, admin:profiles(full_name)")
    .order("changed_at", { ascending: false })
    .order("field")
    .limit(CHANGES_SHOWN)
    .overrideTypes<SavedChange[], { merge: false }>();
  if (error) throw new Error("Could not load the changes of the settings", { cause: error });
  return data;
}

/**
 * Tells every admin, also the one who made the change, because someone else may be using their
 * account. The change is already saved, so this never throws. Returns what to add for the admin.
 */
export async function notifySettingsChanges(who: string, changes: SettingsChange[]) {
  const unsure = " No pudimos comprobar que les llegó el correo a todos los admins: avísales.";
  try {
    const config = emailConfig(process.env.EMAIL_FROM_BOOKINGS || process.env.EMAIL_FROM);
    if (!config) return " Avísales a los otros admins.";
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("email")
      .eq("role", "admin")
      .eq("active", true)
      .overrideTypes<{ email: string }[], { merge: false }>();
    if (error) throw error;
    const email = writeChangesEmail(who, changes, config.siteUrl);
    const results = await sendEmails(
      config,
      data.map((admin) => ({ to: admin.email, ...email })),
    );
    return results.every((result) => result === "sent")
      ? " Les avisamos por correo a los admins."
      : unsure;
  } catch (cause) {
    console.error("Could not tell the admins about a change of the settings", cause);
    return unsure;
  }
}
