"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Shows once that the booking was made. */
export function ReservedNotice() {
  const pathname = usePathname();
  const [reserved] = useState(useSearchParams().has("reserved"));
  useEffect(() => {
    // Without it in the address, the notice does not come back when the page is opened again.
    if (reserved) history.replaceState(null, "", pathname);
  }, [reserved, pathname]);
  if (!reserved) return null;
  return <p role="status">Reservamos tu turno. Queda pendiente hasta que lo confirmemos.</p>;
}
