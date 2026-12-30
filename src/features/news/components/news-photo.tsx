import type { Photo } from "@/shared/lib/photo";
import { PHOTO_WIDTH } from "../domain/photo";

/** Shows a photo with the size that it has in the email. */
export function NewsPhoto({ url, alt }: Photo) {
  return (
    <p>
      {/* next/image cannot optimize a photo that is still in the browser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={alt}
        loading="lazy"
        style={{ display: "block", width: "100%", maxWidth: PHOTO_WIDTH, height: "auto" }}
      />
    </p>
  );
}
