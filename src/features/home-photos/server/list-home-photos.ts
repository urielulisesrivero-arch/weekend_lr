import type { Photo } from "@/shared/lib/photo";
import { createClient } from "@/shared/lib/supabase/server";
import { homePhotoPath } from "../domain/home-photo";

export type HomePhoto = Photo & { id: string };

/** In the order that the admin chose. */
export async function listHomePhotos(): Promise<HomePhoto[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("home_photos")
    .select("id, alt")
    .order("position")
    .overrideTypes<{ id: string; alt: string }[], { merge: false }>();
  if (error) throw new Error("Could not load the photos", { cause: error });
  const bucket = supabase.storage.from("home");
  return data.map(({ id, alt }) => ({
    id,
    alt,
    url: bucket.getPublicUrl(homePhotoPath(id)).data.publicUrl,
  }));
}
