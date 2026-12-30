import { z } from "zod";
import type { PhotoLimits } from "@/shared/lib/photo";

/** The database has the same number, in add_home_photo. */
export const MAX_HOME_PHOTOS = 12;
/** For half of a large screen. The storage bucket has the same limit of bytes. */
export const HOME_PHOTO: PhotoLimits = { maxWidth: 1400, maxHeight: 1400, maxBytes: 400 * 1024 };

export const MANY_HOME_PHOTOS = `Ya hay ${MAX_HOME_PHOTOS} fotos, que es el máximo. Borra una para agregar otra.`;

/** Where the file of a photo is in the storage bucket. */
export const homePhotoPath = (id: string) => `${id}.jpg`;

export const altSchema = z
  .string()
  .trim()
  .min(1, "Escribe qué se ve en la foto.")
  .max(200, "La descripción es demasiado larga. Usa hasta 200 letras.");

export const changeSchema = z.object({
  id: z.uuid(),
  change: z.enum(["earlier", "later", "delete"]),
});
