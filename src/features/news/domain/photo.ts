/** The address of a photo that everyone can open, and what it shows. */
export type Photo = { url: string; alt: string };

/** How wide the emails and the preview show it, in pixels. */
export const PHOTO_WIDTH = 576;
/** The storage bucket has the same limit. It also fits in what a server action accepts. */
export const PHOTO_MAX_BYTES = 800 * 1024;

const FILE_MAX_BYTES = 20 * 1024 * 1024;
export const HEAVY_PHOTO = "La foto es demasiado pesada. Elige otra.";
export const UNREADABLE_PHOTO = "No pudimos leer la foto. Prueba con otra, en formato JPG o PNG.";

/** Returns what is wrong with the file that the admin chose, or null. */
export function checkPhotoFile({ type, size }: { type: string; size: number }): string | null {
  if (!type.startsWith("image/")) return "El archivo no es una imagen. Elige una foto.";
  if (size > FILE_MAX_BYTES) return "La foto pesa más de 20 MB. Elige una más liviana.";
  return null;
}

/** Twice the size of the emails, for sharp screens. Small photos keep their size. */
export function fitPhoto({ width, height }: { width: number; height: number }) {
  const scale = Math.min(1, (PHOTO_WIDTH * 2) / width, (PHOTO_WIDTH * 3) / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Whether it is what the page prepares: a JPEG that is not heavy. */
export async function isPreparedPhoto(file: Blob) {
  if (file.size > PHOTO_MAX_BYTES) return false;
  const start = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  return start[0] === 0xff && start[1] === 0xd8 && start[2] === 0xff;
}
