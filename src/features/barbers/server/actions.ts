"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/features/auth/server/session";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { readFields, type FormState } from "@/shared/lib/form-state";
import { isPreparedPhoto } from "@/shared/lib/photo";
import { createClient } from "@/shared/lib/supabase/server";
import {
  BARBER_PHOTO,
  barberPhotoPath,
  barberSchema,
  changeSchema,
  MANY_BARBERS,
} from "../domain/barber";

const NOT_SAVED = "No pudimos guardar el barbero. Intenta de nuevo.";
const NOT_CHANGED = "No pudimos guardar el cambio. Intenta de nuevo.";
const NOT_DELETED = "No pudimos borrar el barbero. Intenta de nuevo.";
/** Seconds. Short, so a photo that was deleted soon stops being seen. */
const CACHE = "3600";

async function photoBucket() {
  return (await createClient()).storage.from("barbers");
}

/** Whether the file is no longer there. */
async function deletePhoto(photoId: string) {
  const { error } = await (await photoBucket()).remove([barberPhotoPath(photoId)]);
  if (error) console.error("Could not delete the photo of a barber", photoId, error);
  return !error;
}

/** Adds a barber, or changes one when there is an id. */
export async function saveBarber(
  id: string | null,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const values = readFields(formData, [
    "name",
    "specialty",
    "hours",
    "since_year",
    "bio",
    "instagram",
  ]);
  const parsed = barberSchema(Number(shopToday().slice(0, 4))).safeParse(values);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  const photo = formData.get("photo");
  let photoId: string | null = null;
  if (photo !== null) {
    if (!(photo instanceof Blob) || !(await isPreparedPhoto(photo, BARBER_PHOTO))) {
      return { message: NOT_SAVED, values };
    }
    photoId = randomUUID();
    const uploaded = await (
      await photoBucket()
    ).upload(barberPhotoPath(photoId), photo, { contentType: "image/jpeg", cacheControl: CACHE });
    if (uploaded.error) {
      console.error("Could not upload the photo of a barber", uploaded.error);
      return { message: NOT_SAVED, values };
    }
  }

  const { name, specialty, hours, since_year, bio, instagram } = parsed.data;
  const supabase = await createClient();
  const { data: unused, error } = await supabase.rpc("save_barber", {
    p_id: id,
    p_name: name,
    p_specialty: specialty,
    p_hours: hours,
    p_since_year: since_year,
    p_bio: bio,
    p_instagram: instagram,
    p_change_photo: photoId !== null || formData.has("remove_photo"),
    p_photo_id: photoId,
  });
  if (error) {
    // No barber has the file, so nobody could delete it from the panel.
    if (photoId) await deletePhoto(photoId);
    if (error.message === "too_many_barbers") return { message: MANY_BARBERS, values };
    if (error.message === "barber_not_found") {
      return { message: "Otra persona borró este barbero.", values };
    }
    return { message: NOT_SAVED, values };
  }
  if (unused) await deletePhoto(unused as string);
  revalidatePath("/admin/barbers");
  redirect("/admin/barbers?saved=true");
}

/** Moves, shows, hides, or deletes a barber. */
export async function changeBarber(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = changeSchema.safeParse(readFields(formData, ["id", "change"]));
  if (!parsed.success) return { message: NOT_CHANGED };
  const { id, change } = parsed.data;
  const supabase = await createClient();
  // Also after an error, because another admin may have changed the list.
  revalidatePath("/admin/barbers");

  if (change === "earlier" || change === "later") {
    const { error } = await supabase.rpc("move_barber", {
      p_id: id,
      p_earlier: change === "earlier",
    });
    return error ? { message: NOT_CHANGED } : { success: true, message: "Cambiamos el orden." };
  }

  const barbers = supabase.from("barbers");
  if (change !== "delete") {
    const visible = change === "show";
    const { data, error } = await barbers.update({ visible }).eq("id", id).select("id");
    if (error || data.length === 0) return { message: NOT_CHANGED };
    return {
      success: true,
      message: visible ? "Ahora se ve en el inicio." : "Ya no se ve en el inicio.",
    };
  }

  const { data, error } = await barbers
    .select("photo_id")
    .eq("id", id)
    .maybeSingle<{ photo_id: string | null }>();
  if (error) return { message: NOT_DELETED };
  // The file goes first. If something fails later, the barber is still in the panel to try again.
  if (data?.photo_id && !(await deletePhoto(data.photo_id))) return { message: NOT_DELETED };
  const deleted = await supabase.from("barbers").delete().eq("id", id);
  return deleted.error
    ? { message: NOT_DELETED }
    : { success: true, message: "Borramos el barbero." };
}
