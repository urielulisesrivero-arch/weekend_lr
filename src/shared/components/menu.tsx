"use client";

import { usePathname } from "next/navigation";
import { useId, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { Link } from "./link";

export type MenuLink = { href: string; label: string; count?: ReactNode; icon: IconName };

export type MenuGroup = { title: string; links: MenuLink[] };

type Props = { label: string; className?: string; links: MenuLink[] };

/** The link of the page that is open. A page inside a section belongs to the most specific link. */
export function useCurrentLink<T extends MenuLink>(links: T[]): T | undefined {
  const pathname = usePathname();
  return links
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export function MenuLinks({ links, current }: { links: MenuLink[]; current?: MenuLink }) {
  return links.map((link) => (
    <Link key={link.href} href={link.href} aria-current={link === current ? "page" : undefined}>
      <Icon name={link.icon} />
      <span>{link.label}</span> {link.count}
    </Link>
  ));
}

/** Marks the page that is open. */
export function Menu({ label, className, links }: Props) {
  return (
    <nav aria-label={label} className={className}>
      <MenuLinks links={links} current={useCurrentLink(links)} />
    </nav>
  );
}

/** Links with a title above them, to find one among many. */
export function MenuGroups({ groups, current }: { groups: MenuGroup[]; current?: MenuLink }) {
  const id = useId();
  return groups.map(({ title, links }, index) => (
    <div key={title} role="group" aria-labelledby={`${id}-${index}`} className="menu-group">
      <span id={`${id}-${index}`}>{title}</span>
      <MenuLinks links={links} current={current} />
    </div>
  ));
}

/** The same as `Menu`, for a menu with many links. */
export function GroupedMenu({ label, groups }: { label: string; groups: MenuGroup[] }) {
  return (
    <nav aria-label={label}>
      <MenuGroups groups={groups} current={useCurrentLink(groups.flatMap(({ links }) => links))} />
    </nav>
  );
}
