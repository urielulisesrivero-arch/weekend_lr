"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type TouchEvent,
} from "react";
import { Icon } from "@/shared/components/icon";
import type { HomePhoto } from "../server/list-home-photos";

const SECONDS = 6;
/** Pixels. Less than this is a tap, or someone who goes down the page. */
const SWIPE = 40;
/** The photo that comes with the page, for when there is no other one. */
const SHOP = "shop";
const CALM = "(prefers-reduced-motion: reduce)";

function watchCalm(onChange: () => void) {
  const query = matchMedia(CALM);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Shows the photos that the admins chose, one by one. Without any, `children`, the photo of the shop. */
export function ChangingPhotos({ photos, children }: { photos: HomePhoto[]; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  /** The one to show, and the one that stays in view until it loads. */
  const [{ wanted, before }, setChosen] = useState(() => {
    const first = photos[0]?.id ?? SHOP;
    return { wanted: first, before: first };
  });
  const [loaded, setLoaded] = useState<string[]>([]);
  const [broken, setBroken] = useState<string[]>([]);
  const [inView, setInView] = useState(false);
  /** What the visitor chose, or null. */
  const [choice, setChoice] = useState<boolean | null>(null);
  // Nothing moves by itself for the people who asked their device for less movement.
  const calm = useSyncExternalStore(
    watchCalm,
    () => matchMedia(CALM).matches,
    () => true,
  );
  const playing = choice ?? !calm;

  const slides = photos.filter(({ id }) => !broken.includes(id));
  const order = slides.length > 0 ? slides.map(({ id }) => id) : [SHOP];
  const total = order.length;
  const isReady = (id: string) => id === SHOP || loaded.includes(id);
  // One that does not load is no longer in the order.
  const shown = [wanted, before].find((id) => order.includes(id) && isReady(id)) ?? order[0]!;
  const target = order.includes(wanted) ? wanted : shown;
  const step = (by: number) => order[(order.indexOf(target) + by + total) % total]!;
  const next = step(1);
  const nextReady = isReady(next);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry!.isIntersecting));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView || !nextReady || total === 1) return;
    const timer = setTimeout(() => setChosen({ wanted: next, before: shown }), SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [playing, inView, nextReady, next, shown, total]);

  /** The first photo comes with the page, so it can load, or fail, before React listens to it. */
  function checkFirst(image: HTMLImageElement | null) {
    if (!image?.complete || image.dataset.id !== photos[0]?.id) return;
    const { id } = photos[0]!;
    const update = (ids: string[]) => (ids.includes(id) ? ids : [...ids, id]);
    if (image.naturalWidth > 0) setLoaded(update);
    else setBroken(update);
  }

  const back = () => setChosen({ wanted: step(-1), before: shown });
  const forward = () => setChosen({ wanted: next, before: shown });

  function endTouch(event: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || total === 1) return;
    const { clientX, clientY } = event.changedTouches[0]!;
    const [x, y] = [clientX - start.x, clientY - start.y];
    if (Math.abs(x) < SWIPE || Math.abs(x) < Math.abs(y)) return;
    if (x > 0) back();
    else forward();
  }

  return (
    <div
      ref={box}
      className="changing-photos"
      role="group"
      aria-label="Fotos de la barbería"
      onTouchStart={({ touches }) => {
        // Two fingers are for zooming.
        const finger = touches[0];
        touch.current =
          touches.length === 1 && finger ? { x: finger.clientX, y: finger.clientY } : null;
      }}
      onTouchEnd={endTouch}
    >
      {shown === SHOP && <div data-shown>{children}</div>}
      {slides.map(({ id, url, alt }) => {
        // Only the one to show and the next one, so the page does not wait for all of them.
        const needed = id === target || (inView && id === next);
        return (
          <div key={id} data-shown={id === shown}>
            {(needed || loaded.includes(id)) && (
              // The browser of the admin already made it small.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                ref={checkFirst}
                data-id={id}
                src={url}
                alt={alt}
                decoding="async"
                fetchPriority={id === photos[0]?.id ? "high" : "low"}
                onLoad={() => setLoaded((ids) => (ids.includes(id) ? ids : [...ids, id]))}
                onError={() => setBroken((ids) => [...ids, id])}
              />
            )}
          </div>
        );
      })}
      {total > 1 && (
        <div className="photo-buttons">
          <button type="button" aria-label="Foto anterior" onClick={back}>
            <Icon name="back" />
          </button>
          <button
            type="button"
            aria-label={playing ? "Pausar las fotos" : "Pasar las fotos solas"}
            onClick={() => setChoice(!playing)}
          >
            <Icon name={playing ? "pause" : "play"} />
          </button>
          <button type="button" aria-label="Foto siguiente" onClick={forward}>
            <Icon name="forward" />
          </button>
          {/* Screen readers only say it when the visitor is the one who changes the photo. */}
          <p className="visually-hidden" aria-live={playing ? "off" : "polite"}>
            Foto {order.indexOf(shown) + 1} de {total}
          </p>
        </div>
      )}
    </div>
  );
}
