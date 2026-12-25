"use client";

import { useEffect, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  addEventListener("online", onChange);
  addEventListener("offline", onChange);
  return () => {
    removeEventListener("online", onChange);
    removeEventListener("offline", onChange);
  };
}

/** Warns when the connection is lost, and prepares the page that opens without one. */
export function OfflineNotice() {
  useEffect(() => {
    // Some private windows refuse it. The site works the same without it.
    navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
  }, []);
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  return (
    <div aria-live="polite" className="offline">
      {!online && "No tienes conexión. Lo que envíes ahora no se va a guardar."}
    </div>
  );
}
