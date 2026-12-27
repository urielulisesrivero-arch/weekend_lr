"use client";

import Image from "next/image";
import Script from "next/script";
import { useState, type DetailedHTMLProps, type HTMLAttributes } from "react";

const FILES = "/cortes-360";
/** Browsers keep the images for a year. Change it after replacing any of them. */
const VERSION = "4";
const BACKDROP = `${FILES}/img/fondo.webp?v=${VERSION}`;
/** The picture that the viewer shows first, from the side. */
const STILL = "sm/side/12.webp";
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

/** The person chooses a haircut, and turns it with the mouse, a finger, or the arrow keys. */
export function Haircuts() {
  const [chosen, setChosen] = useState(HAIRCUTS[0]!);
  return (
    <section aria-labelledby="haircuts-title">
      <h2 id="haircuts-title">Elige tu corte</h2>
      <p>Toca un corte para verlo en grande. Deslízalo para girarlo.</p>
      <div className="haircuts">
        <div className="haircut-choices" role="radiogroup" aria-labelledby="haircuts-title">
          {HAIRCUTS.map((haircut) => (
            <label key={haircut.cut}>
              <input
                type="radio"
                name="haircut"
                className="visually-hidden"
                checked={haircut === chosen}
                onChange={() => setChosen(haircut)}
                // Without it, some browsers mark the choice of the last visit.
                autoComplete="off"
              />
              <Image
                src={`${FILES}/img/${haircut.cut}/${STILL}?v=${VERSION}`}
                alt=""
                width={480}
                height={480}
                unoptimized
                style={{ backgroundImage: `url("${BACKDROP}")` }}
              />
              {haircut.name}
            </label>
          ))}
        </div>
        <haircut-360
          cut={chosen.cut}
          base={`${FILES}/img`}
          backdrop={BACKDROP}
          version={VERSION}
          role="img"
          tabIndex={0}
          aria-label={`${chosen.name}. Gíralo con las flechas.`}
        />
      </div>
      <Script src={`${FILES}/haircut-360.js`} />
    </section>
  );
}
