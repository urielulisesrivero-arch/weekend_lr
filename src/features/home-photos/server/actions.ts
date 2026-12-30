"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/session";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { isPreparedPhoto } from "@/shared/lib/photo";
import { createClient } from "@/shared/lib/supabase/server";
import {
  altSchema,
  changeSchema,
  HOME_PHOTO,
  homePhotoPath,
  MANY_HOME_PHOTOS,
} from "../domain/home-photo";

const NOT_ADDED = "No pudimos agregar la foto. Intenta de nuevo.";
const NOT_CHANGED = "No pudimos guardar el cambio. Intenta de nuevo.";
/** Seconds. Short, so a photo that was deleted soon stops being seen. */
const CACHE = "3600";

export async function addHomePhoto(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const { photoAlt } = readFields(formData, ["photoAlt"]);
  const alt = altSchema.safeParse(photoAlt);
  if (!alt.success) return { errors: { photoAlt: alt.error.issues.map((item) => item.message) } };
  const photo = formData.get("photo");
  if (!(photo instanceof Blob) || !(await isPreparedPhoto(photo, HOME_PHOTO))) {
    return { message: NOT_ADDED };
  }

  const supabase = await createClient();
  const bucket = supabase.storage.from("home");
  const id = randomUUID();
  const path = homePhotoPath(id);
  const uploaded = await bucket.upload(path, photo, {
    contentType: "image/jpeg",
    cacheControl: CACHE,
  });
  if (uploaded.error) {
    console.error("Could not upload the photo", uploaded.error);
    return { message: NOT_ADDED };
  }
  const { error } = await supabase.rpc("add_home_photo", { p_id: id, p_alt: alt.data });
  if (error) {
    // Nobody would see the file in the panel, so nobody could delete it.
    const removed = await bucket.remove([path]);
    if (removed.error) console.error("Could not delete the file of a photo", path, removed.error);
    revalidatePath("/admin/photos");
    return { message: error.message === "too_many_photos" ? MANY_HOME_PHOTOS : NOT_ADDED };
  }
  revalidatePath("/admin/photos");
  return { success: true, message: "Agregamos la foto al inicio." };
}

/** Moves or deletes a photo. */
export async function changeHomePhoto(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const parsed = changeSchema.safeParse(readFields(formData, ["id", "change"]));
  if (!parsed.success) return { message: NOT_CHANGED };
  const { id, change } = parsed.data;
  const supabase = await createClient();

  if (change !== "delete") {
    const { error } = await supabase.rpc("move_home_photo", {
      p_id: id,
      p_earlier: change === "earlier",
    });
    revalidatePath("/admin/photos");
    return error ? { message: NOT_CHANGED } : { success: true, message: "Movimos la foto." };
  }

  // The file goes first. If something fails later, the photo is still in the panel to try again.
  const file = await supabase.storage.from("home").remove([homePhotoPath(id)]);
  if (file.error) {
    console.error("Could not delete the file of a photo", file.error);
    return { message: "No pudimos borrar la foto. Intenta de nuevo." };
  }
  const { error } = await supabase.from("home_photos").delete().eq("id", id);
  revalidatePath("/admin/photos");
  return error
    ? { message: "No pudimos borrar la foto. Intenta de nuevo." }
    : { success: true, message: "Borramos la foto." };
}
