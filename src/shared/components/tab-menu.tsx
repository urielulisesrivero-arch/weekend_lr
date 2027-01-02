"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { Icon } from "./icon";
import { MenuGroups, MenuLinks, useCurrentLink, type MenuGroup, type MenuLink } from "./menu";

type Props = { label: string; daily: MenuLink[]; groups: MenuGroup[] };

/** For a phone: the daily links are always in view, and "Más" opens the others above them. */
export function TabMenu({ label, daily, groups }: Props) {
  const id = useId();
  const more = useRef<HTMLDivElement>(null);
  // Browsers without popovers, such as Safari 16, get the other menu from the styles.
  const close = () => more.current?.hidePopover?.();
  // The layout stays between pages, also when the browser goes back.
  const pathname = usePathname();
  useEffect(close, [pathname]);
  const current = useCurrentLink([...daily, ...groups.flatMap(({ links }) => links)]);
  const inside = current && !daily.includes(current) ? current : undefined;
  return (
    <nav aria-label={label} className="tabs">
      <MenuLinks links={daily} current={current} />
      <button
        type="button"
        popoverTarget={id}
        aria-label={inside && `Más, sección abierta: ${inside.label}`}
        data-current={inside && true}
      >
        <Icon name="grid" />
        <span>Más</span>
      </button>
      {/* The click also closes it for the section that is already open. */}
      <div ref={more} id={id} popover="auto" onClick={close}>
        <MenuGroups groups={groups} current={current} />
      </div>
    </nav>
  );
}
