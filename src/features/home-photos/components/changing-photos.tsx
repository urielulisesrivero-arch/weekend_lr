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
const CALM = "(prefers-reduced-motion: reduce)";

function watchCalm(onChange: () => void) {
  const query = matchMedia(CALM);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Shows `children`, the photo of the shop, and then the ones that the admins chose, one by one. */
export function ChangingPhotos({ photos, children }: { photos: HomePhoto[]; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [shown, setShown] = useState(0);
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
  const total = slides.length + 1;
  const current = shown % total;
  const next = (current + 1) % total;
  // The first one is the photo of the shop, which comes with the page.
  const nextReady = next === 0 || loaded.includes(slides[next - 1]!.id);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setInView(entry!.isIntersecting));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !inView || !nextReady || total === 1) return;
    const timer = setTimeout(() => setShown(next), SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [playing, inView, nextReady, next, total]);

  const back = () => setShown((current + total - 1) % total);
  const forward = () => setShown(next);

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
      <div data-shown={current === 0}>{children}</div>
      {slides.map(({ id, url, alt }, index) => {
        const position = index + 1;
        // Only the one in view and the next one, so the page does not wait for all of them.
        const wanted = position === current || (inView && position === next);
        return (
          <div key={id} data-shown={position === current}>
            {(wanted || loaded.includes(id)) && (
              // The browser of the admin already made it small.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt={alt}
                decoding="async"
                fetchPriority="low"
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
            Foto {current + 1} de {total}
          </p>
        </div>
      )}
    </div>
  );
}
