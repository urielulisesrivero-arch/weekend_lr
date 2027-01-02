import { z } from "zod";
import type { PhotoLimits } from "@/shared/lib/photo";

export type Barber = {
  id: string;
  name: string;
  specialty: string | null;
  /** The days and hours when they are at the shop, as the admin wrote them. */
  hours: string | null;
  /** The year when they started. */
  since_year: number | null;
  bio: string | null;
  /** Without the @. */
  instagram: string | null;
  visible: boolean;
  /** The address of the photo, if there is one. */
  photo: string | null;
};

/** The database has the same number, in save_barber. */
export const MAX_BARBERS = 12;
/** The storage bucket has the same limit of bytes. */
export const BARBER_PHOTO: PhotoLimits = { maxWidth: 900, maxHeight: 1200, maxBytes: 300 * 1024 };

export const MANY_BARBERS = `Ya hay ${MAX_BARBERS} barberos, que es el máximo. Borra uno para agregar otro.`;

/** Where the file of a photo is in the storage bucket. */
export const barberPhotoPath = (photoId: string) => `${photoId}.jpg`;

/** A text that can be empty, which is saved as null. */
const optional = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((value) => value || null);

/** Accepts what people paste: the name, with or without the @, or the address of the account. */
function readInstagram(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/^@/, "");
}

/** `thisYear` is the one of the shop. */
export const barberSchema = (thisYear: number) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, "Escribe el nombre del barbero.")
      .max(60, "El nombre es demasiado largo."),
    specialty: optional(80, "La especialidad es demasiado larga. Usa hasta 80 letras."),
    hours: optional(120, "Los días y horarios son demasiado largos. Usa hasta 120 letras."),
    since_year: z
      .string()
      .trim()
      .refine(
        (value) =>
          value === "" ||
          (/^\d{4}$/.test(value) && Number(value) >= 1950 && Number(value) <= thisYear),
        `Escribe un año entre 1950 y ${thisYear}. Ejemplo: 2015.`,
      )
      .transform((value) => (value ? Number(value) : null)),
    // The browser sends two characters for each new line, and counts one.
    bio: z
      .string()
      .transform((value) => value.replaceAll("\r\n", "\n"))
      .pipe(optional(600, "El recorrido es demasiado largo. Usa hasta 600 letras.")),
    instagram: z
      .string()
      .transform(readInstagram)
      .refine(
        (value) => /^[a-z0-9._]{0,30}$/.test(value),
        "Escribe el usuario de Instagram. Ejemplo: @weekend_lr.",
      )
      .transform((value) => value || null),
  });

export const changeSchema = z.object({
  id: z.uuid(),
  change: z.enum(["earlier", "later", "show", "hide", "delete"]),
});

/** For example "8 años de experiencia". Empty when nobody said the year. */
export function describeExperience(sinceYear: number | null, thisYear: number) {
  if (sinceYear === null) return "";
  const years = thisYear - sinceYear;
  if (years < 1) return "Empezó este año";
  return years === 1 ? "1 año de experiencia" : `${years} años de experiencia`;
}
