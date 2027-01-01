"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** What comes up by itself: the titles, and each card of a list. */
const PIECES =
  "section > h2, section > h2 + p, .services > li, .barbers > li, .haircuts, .columns > *";
const STEP = 90;

/**
 * Each piece rises as it enters the screen, one after another when several enter together. Nothing
 * is hidden while it waits, so the page is whole without JavaScript.
 */
export function RiseOnScroll({ children }: { children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      // The first time, it tells where each one is. The ones on the screen stay still.
      const entering = entries.filter(({ target, isIntersecting }) => {
        const first = !seen.has(target);
        seen.add(target);
        if (isIntersecting) observer.unobserve(target);
        return isIntersecting && !first;
      });
      entering.forEach(({ target }, index) =>
        target.animate(
          { opacity: [0, 1], translate: ["0 2.5rem", "0 0"] },
          {
            duration: 700,
            delay: index * STEP,
            easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
            fill: "backwards",
          },
        ),
      );
    });
    area.current!.querySelectorAll(PIECES).forEach((piece) => observer.observe(piece));
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={area} className="rise-on-scroll">
      {children}
    </div>
  );
}
