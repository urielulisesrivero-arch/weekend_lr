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

/** Runs before the form does anything, so the page keeps what the person wrote. */
function stopWhileOffline(event: SubmitEvent) {
  if (navigator.onLine) return;
  event.preventDefault();
  event.stopPropagation();
  // Unlike the notice, it is also seen over an open dialog.
  alert("No tienes conexión, así que no se envió. Intenta de nuevo cuando vuelva.");
}

/** Warns when the connection is lost, and prepares the page that opens without one. */
export function OfflineNotice() {
  useEffect(() => {
    // Some private windows refuse it. The site works the same without it.
    navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
  }, []);
  useEffect(() => {
    // On the window, it goes before React and covers every form of the site.
    addEventListener("submit", stopWhileOffline, true);
    return () => removeEventListener("submit", stopWhileOffline, true);
  }, []);
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  return (
    <div aria-live="polite" className="offline">
      {!online && "No tienes conexión. Podrás enviar tus cambios cuando vuelva."}
    </div>
  );
}
