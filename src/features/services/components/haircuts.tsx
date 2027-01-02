"use client";

import Script from "next/script";
import {
  useRef,
  useState,
  useSyncExternalStore,
  type DetailedHTMLProps,
  type HTMLAttributes,
} from "react";
import { Icon, type IconName } from "@/shared/components/icon";
import { Link } from "@/shared/components/link";

const FILES = "/cortes-360";
/** Browsers keep the images for a year. Change it after replacing any of them. */
const VERSION = "7";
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

type Viewer = HTMLElement & { spin?: () => void };

function watchFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

/** The person chooses a haircut and a beard, and turns them with a drag or the arrow keys. */
export function Haircuts() {
  const [haircut, setHaircut] = useState(HAIRCUTS[0]!);
  const [beard, setBeard] = useState(BEARDS[0]!);
  // A phone shows one of the two lists.
  const [open, setOpen] = useState("Corte");
  const viewer = useRef<Viewer>(null);
  const frame = useRef<HTMLDivElement>(null);
  // An iPhone cannot open it, so it does not get the button.
  const canExpand = useSyncExternalStore(
    watchFullscreen,
    () => document.fullscreenEnabled,
    () => false,
  );
  const expanded = useSyncExternalStore(
    watchFullscreen,
    () => document.fullscreenElement !== null,
    () => false,
  );
  const lists = [
    {
      title: "Corte",
      icon: "scissors" as const,
      looks: HAIRCUTS,
      chosen: haircut,
      choose: setHaircut,
      firstStill: 0,
    },
    {
      title: "Barba",
      icon: "beard" as const,
      looks: BEARDS,
      chosen: beard,
      choose: setBeard,
      firstStill: HAIRCUTS.length,
    },
  ];
  return (
    <section className="tile" aria-labelledby="haircuts-title">
      <h2 id="haircuts-title">
        <Icon name="face" />
        Encontrá tu próximo look
      </h2>
      <p>Elegí corte y barba, y arrastrá para girar.</p>
      <div className="haircuts">
        <div ref={frame} className="look-viewer">
          <haircut-360
            ref={viewer}
            cut={haircut.id}
            beard={beard.id}
            base={`${FILES}/img`}
            backdrop={BACKDROP}
            version={VERSION}
            role="img"
            tabIndex={0}
            aria-label={`${haircut.name}, ${beard.name}. Giralo con las flechas.`}
          />
          <button
            type="button"
            aria-label="Dar una vuelta"
            onClick={() => viewer.current?.spin?.()}
          >
            <Icon name="turn" />
          </button>
          {canExpand && (
            <button
              type="button"
              aria-label={expanded ? "Salir de la pantalla completa" : "Ver en pantalla completa"}
              onClick={() =>
                expanded ? document.exitFullscreen() : frame.current!.requestFullscreen()
              }
            >
              <Icon name={expanded ? "shrink" : "expand"} />
            </button>
          )}
          {/* The text above already says it. */}
          <span aria-hidden>
            <Icon name="cube" />
            Arrastrá para girar
          </span>
        </div>
        <div className="looks">
          <div className="look-tabs">
            {lists.map(({ title, icon, chosen }) => (
              <button
                key={title}
                type="button"
                aria-pressed={title === open}
                onClick={() => setOpen(title)}
              >
                <Icon name={icon} />
                <span>
                  {title} <small>{chosen.name}</small>
                </span>
              </button>
            ))}
          </div>
          {lists.map((list) => (
            <LookList key={list.title} {...list} open={list.title === open} />
          ))}
          <Link className="button" href="/bookings/new">
            <Icon name="book" />
            Reservar un turno
            <Icon name="arrow" />
          </Link>
        </div>
      </div>
      <Script src={`${FILES}/haircut-360.js`} />
    </section>
  );
}

type LookListProps = {
  title: string;
  icon: IconName;
  looks: Look[];
  chosen: Look;
  choose: (look: Look) => void;
  firstStill: number;
  open: boolean;
};

function LookList({ title, icon, looks, chosen, choose, firstStill, open }: LookListProps) {
  return (
    <fieldset data-open={open}>
      <legend>
        <Icon name={icon} />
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
