import type { SupabaseClient } from "@supabase/supabase-js";
import type { Photo } from "@/shared/lib/photo";

const bucket = (supabase: SupabaseClient) => supabase.storage.from("news");
const photoPath = (messageId: string) => `${messageId}.jpg`;

/** The photo of a message, or null when it has none. */
export function newsPhoto(
  supabase: SupabaseClient,
  messageId: string,
  alt: string | null,
): Photo | null {
  if (alt === null) return null;
  return { url: bucket(supabase).getPublicUrl(photoPath(messageId)).data.publicUrl, alt };
}

/** Returns whether the photo of the message is saved. Only admins can. */
export async function savePhoto(supabase: SupabaseClient, messageId: string, file: Blob) {
  const { error } = await bucket(supabase).upload(photoPath(messageId), file, {
    contentType: "image/jpeg",
    cacheControl: "31536000",
  });
  // It is already there when the same form is sent twice.
  if (!error || ("statusCode" in error && error.statusCode === "409")) return true;
  console.error("Could not save the photo", error);
  return false;
}
