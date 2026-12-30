import type { HomePhoto } from "../server/list-home-photos";

/** The photos that the admins chose. Without any, the home page does not show this part. */
export function HomePhotos({ photos }: { photos: HomePhoto[] }) {
  if (photos.length === 0) return null;
  return (
    <section aria-labelledby="photos-title">
      <h2 id="photos-title">Nuestro trabajo</h2>
      <ul className="photos">
        {photos.map(({ id, url, alt }) => (
          <li key={id}>
            {/* The browser of the admin already made it small, so nothing has to optimize it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={alt} loading="lazy" decoding="async" />
          </li>
        ))}
      </ul>
    </section>
  );
}
