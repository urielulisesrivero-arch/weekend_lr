"use client";

import Script from "next/script";
import { useState, type DetailedHTMLProps, type HTMLAttributes } from "react";
import { Link } from "@/shared/components/link";

const FILES = "/cortes-360";
/** Browsers keep the images for a year. Change it after replacing any of them. */
const VERSION = "5";
const BACKDROP = `${FILES}/img/fondo.webp?v=${VERSION}`;
/** One small picture of each choice, in a row and in this order. The first beard is none. */
const STILLS = `${FILES}/img/muestras.webp?v=${VERSION}`;
const HAIRCUTS = [
  { id: "low-mullet", name: "Low Mullet" },
  { id: "burst-fade", name: "Burst Fade" },
  { id: "mohicano", name: "Mohicano" },
  { id: "taper", name: "Taper" },
  { id: "slick-back", name: "Slick Back" },
  { id: "wolf-cut", name: "Wolf Cut" },
];
const BEARDS = [
  { id: "", name: "Sin barba" },
  { id: "italian", name: "Italiana" },
  { id: "short-boxed", name: "Short Boxed" },
  { id: "stubble", name: "Stubble" },
  { id: "van-dyke", name: "Van Dyke" },
  { id: "beard-fade", name: "Beard Fade" },
  { id: "ducktail", name: "Ducktail" },
];
const LAST_STILL = HAIRCUTS.length + BEARDS.length - 1;

type Look = (typeof HAIRCUTS)[number];
type ViewerProps = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
  cut: string;
  beard: string;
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

/** The person chooses a haircut and a beard, and turns them with a drag or the arrow keys. */
export function Haircuts() {
  const [haircut, setHaircut] = useState(HAIRCUTS[0]!);
  const [beard, setBeard] = useState(BEARDS[0]!);
  // A phone shows one of the two lists.
  const [open, setOpen] = useState("Corte");
  const lists = [
    { title: "Corte", looks: HAIRCUTS, chosen: haircut, choose: setHaircut, firstStill: 0 },
    {
      title: "Barba",
      looks: BEARDS,
      chosen: beard,
      choose: setBeard,
      firstStill: HAIRCUTS.length,
    },
  ];
  return (
    <section aria-labelledby="haircuts-title">
      <h2 id="haircuts-title">Encontrá tu próximo look</h2>
      <p>Elegí corte y barba, y arrastrá para girar.</p>
      <div className="haircuts">
        <haircut-360
          cut={haircut.id}
          beard={beard.id}
          base={`${FILES}/img`}
          backdrop={BACKDROP}
          version={VERSION}
          role="img"
          tabIndex={0}
          aria-label={`${haircut.name}, ${beard.name}. Gíralo con las flechas.`}
        />
        <div className="looks">
          <div className="look-tabs">
            {lists.map(({ title, chosen }) => (
              <button
                key={title}
                type="button"
                aria-pressed={title === open}
                onClick={() => setOpen(title)}
              >
                {title} <small>{chosen.name}</small>
              </button>
            ))}
          </div>
          {lists.map((list) => (
            <LookList key={list.title} {...list} open={list.title === open} />
          ))}
          <Link className="button" href="/bookings/new">
            Reservar un turno
          </Link>
        </div>
      </div>
      <Script src={`${FILES}/haircut-360.js`} />
    </section>
  );
}

type LookListProps = {
  title: string;
  looks: Look[];
  chosen: Look;
  choose: (look: Look) => void;
  firstStill: number;
  open: boolean;
};

function LookList({ title, looks, chosen, choose, firstStill, open }: LookListProps) {
  return (
    <fieldset data-open={open}>
      <legend>
        {title} <span>{chosen.name}</span>
      </legend>
      <div className="look-choices">
        {looks.map((look, index) => (
          <label key={look.id}>
            <input
              type="radio"
              name={title}
              className="visually-hidden"
              checked={look === chosen}
              onChange={(event) => {
                choose(look);
                // On a phone, the list moves sideways, and the next choices come into view.
                const label = event.target.parentElement!;
                const list = label.parentElement!;
                const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
                list.scrollBy({
                  left:
                    label.getBoundingClientRect().left - (list.clientWidth - label.clientWidth) / 2,
                  behavior: calm ? "auto" : "smooth",
                });
              }}
              // Without it, some browsers mark the choice of the last visit.
              autoComplete="off"
            />
            <span
              className="look-still"
              style={{
                backgroundImage: `url("${STILLS}")`,
                backgroundPositionX: `${((firstStill + index) / LAST_STILL) * 100}%`,
              }}
            />
            {look.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
