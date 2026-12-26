import Script from "next/script";
import type { DetailedHTMLProps, HTMLAttributes } from "react";

const FILES = "/cortes-360";
/** Browsers keep the images for a year. Change it after replacing any of them. */
const VERSION = "4";
const HAIRCUTS = [
  { cut: "low-mullet", name: "Low Mullet" },
  { cut: "burst-fade", name: "Burst Fade" },
  { cut: "mohicano", name: "Mohicano" },
  { cut: "taper", name: "Taper" },
];

type ViewerProps = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  cut: string;
  base: string;
  backdrop: string;
  version: string;
};
declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "haircut-360": ViewerProps;
    }
  }
}

/** Haircuts that turn with the mouse, a finger, or the arrow keys. */
export function Haircuts() {
  return (
    <section aria-labelledby="haircuts-title">
      <h2 id="haircuts-title">Cortes en 360°</h2>
      <p>Pasa el mouse o desliza el dedo hacia los costados para girarlos.</p>
      <div className="haircuts">
        {HAIRCUTS.map(({ cut, name }) => (
          <figure key={cut}>
            <haircut-360
              cut={cut}
              base={`${FILES}/img`}
              backdrop={`${FILES}/img/fondo.webp?v=${VERSION}`}
              version={VERSION}
              role="img"
              tabIndex={0}
              aria-label={`${name}, vista 360°`}
            />
            <figcaption>{name}</figcaption>
          </figure>
        ))}
      </div>
      <Script src={`${FILES}/haircut-360.js`} />
    </section>
  );
}
