import type { PhotoLimits } from "@/shared/lib/photo";

/** How wide the emails and the preview show it, in pixels. */
export const PHOTO_WIDTH = 576;
/** The storage bucket has the same limit. It also fits in what a server action accepts. */
export const PHOTO_MAX_BYTES = 800 * 1024;
/** Twice the size of the emails, for sharp screens. */
export const NEWS_PHOTO: PhotoLimits = {
  maxWidth: PHOTO_WIDTH * 2,
  maxHeight: PHOTO_WIDTH * 3,
  maxBytes: PHOTO_MAX_BYTES,
};
