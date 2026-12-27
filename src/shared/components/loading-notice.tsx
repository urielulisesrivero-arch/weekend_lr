"use client";

import { useLinkStatus } from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const PLACE = "loading";
/** Most pages open before this, so the notice does not flash. */
const DELAY = 300;

/** Goes once in the layout. Screen readers only read what appears in a place that they know. */
export function LoadingPlace() {
  return <div id={PLACE} aria-live="polite" />;
}

/** Goes inside a link, and shows its notice in the place above. */
export function LoadingNotice() {
  const { pending } = useLinkStatus();
  return pending && <DelayedNotice />;
}

function DelayedNotice() {
  const [place, setPlace] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setPlace(document.getElementById(PLACE)), DELAY);
    return () => clearTimeout(timer);
  }, []);
  return place && createPortal(<p className="loading">Cargando…</p>, place);
}
