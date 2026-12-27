"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "./link";

type MenuLink = { href: string; label: string; count?: ReactNode };

type Props = { label: string; className?: string; links: MenuLink[] };

/** Marks the page that is open. A page inside a section marks the most specific link. */
export function Menu({ label, className, links }: Props) {
  const pathname = usePathname();
  const current = links
    .filter(({ href }) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const nav = useRef<HTMLElement>(null);
  // On a phone, the menu can be wider than the screen.
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (nav.current && link) {
      nav.current.scrollLeft =
        link.offsetLeft - nav.current.offsetLeft - (nav.current.clientWidth - link.offsetWidth) / 2;
    }
  }, [pathname]);
  return (
    <nav ref={nav} aria-label={label} className={className}>
      {links.map((link) => (
        <Link key={link.href} href={link.href} aria-current={link === current ? "page" : undefined}>
          {link.label} {link.count}
        </Link>
      ))}
    </nav>
  );
}
