"use client";

import { useEffect, useRef, useState } from "react";

const STARS = [1, 2, 3, 4, 5];

/** Five stars that light up one by one, the first time that they are on the screen. */
export function RatingStars() {
  const stars = useRef<HTMLSpanElement>(null);
  // Without JavaScript, they are always lit.
  const [state, setState] = useState<"waiting" | "lighting">();
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) observer.disconnect();
        setState(entry?.isIntersecting ? "lighting" : "waiting");
      },
      { threshold: 1 },
    );
    observer.observe(stars.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={stars} className="stars" data-state={state} aria-hidden>
      {STARS.map((star) => (
        <svg key={star} viewBox="0 0 24 24" style={{ animationDelay: `${0.1 + star * 0.2}s` }}>
          <path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z" />
        </svg>
      ))}
    </span>
  );
}
