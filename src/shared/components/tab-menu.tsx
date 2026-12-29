"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { Icon } from "./icon";
import { MenuLinks, useCurrentLink, type MenuLink } from "./menu";

type Props = { label: string; links: (MenuLink & { daily?: boolean })[] };

/** For a phone: the daily links are always in view, and "Más" opens the others above them. */
export function TabMenu({ label, links }: Props) {
  const id = useId();
  const more = useRef<HTMLDivElement>(null);
  // Browsers without popovers, such as Safari 16, get the other menu from the styles.
  const close = () => more.current?.hidePopover?.();
  // The layout stays between pages, also when the browser goes back.
  const pathname = usePathname();
  useEffect(close, [pathname]);
  const current = useCurrentLink(links);
  const inside = current && !current.daily ? current : undefined;
  return (
    <nav aria-label={label} className="tabs">
      <MenuLinks links={links.filter(({ daily }) => daily)} current={current} />
      <button
        type="button"
        popoverTarget={id}
        aria-label={inside && `Más, sección abierta: ${inside.label}`}
        data-current={inside && true}
      >
        <Icon name="more" />
        <span>Más</span>
      </button>
      {/* The click also closes it for the section that is already open. */}
      <div ref={more} id={id} popover="auto" onClick={close}>
        <MenuLinks links={links.filter(({ daily }) => !daily)} current={current} />
      </div>
    </nav>
  );
}
