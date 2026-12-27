"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/** A message for whoever arrives with this name in the address. It is shown once. */
export function OnceNotice({ name, children }: { name: string; children: ReactNode }) {
  const pathname = usePathname();
  const [shown] = useState(useSearchParams().has(name));
  useEffect(() => {
    // Without it in the address, the notice does not come back when the page is opened again.
    if (shown) history.replaceState(null, "", pathname);
  }, [shown, pathname]);
  if (!shown) return null;
  return <p role="status">{children}</p>;
}
