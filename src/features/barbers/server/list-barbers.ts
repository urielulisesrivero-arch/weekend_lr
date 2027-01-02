import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/shared/lib/supabase/server";
import { barberPhotoPath, type Barber } from "../domain/barber";

const COLUMNS = "id, name, specialty, hours, since_year, bio, instagram, visible, photo_id";
type Row = Omit<Barber, "photo"> & { photo_id: string | null };

function withPhoto(supabase: SupabaseClient, { photo_id, ...barber }: Row): Barber {
  const photo =
    photo_id &&
    supabase.storage.from("barbers").getPublicUrl(barberPhotoPath(photo_id)).data.publicUrl;
  return { ...barber, photo };
}

/** In the order that the admin chose. Only the admins get the hidden ones. */
export async function listBarbers() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("barbers")
    .select(COLUMNS)
    .order("position")
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error("Could not load the barbers", { cause: error });
  return data.map((row) => withPhoto(supabase, row));
}

/** Null when there is none with that id. */
export async function getBarber(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("barbers")
    .select(COLUMNS)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<Row, { merge: false }>();
  // The address can have anything in the place of the id.
  if (error?.code === "22P02") return null;
  if (error) throw new Error("Could not load the barber", { cause: error });
  return data && withPhoto(supabase, data);
}
