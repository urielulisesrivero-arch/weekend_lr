import type { ReactNode } from "react";

/** Line icons of 24 by 24. They go next to words, so screen readers skip them. */
const ICONS = {
  calendar: <path d="M4 6h16v14H4zM4 10.5h16M8.5 3v5M15.5 3v5" />,
  book: <path d="M4 6h16v14H4zM8.5 3v5M15.5 3v5M12 10.5v6M9 13.5h6" />,
  points: (
    <path d="M4 10h16v10H4zM3 6.5h18V10H3zM12 6.5V20M12 6.5C9 6.5 7.5 5.5 7.5 4.2 7.5 2 11 2 12 6.5c1-4.5 4.5-4.5 4.5-2.3 0 1.3-1.5 2.3-4.5 2.3" />
  ),
  user: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c.6-4 3.6-6 8-6s7.4 2 8 6" />,
  users: (
    <path d="M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.4-3.6 2.9-5.5 6.5-5.5s6.1 1.9 6.5 5.5M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 15c2 .8 3.2 2.5 3.5 5" />
  ),
  scissors: (
    <path d="M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.5 7.7 21 18.5M8.5 16.3 21 5.5" />
  ),
  razor: <path d="M3 8.5 15 5l6 0v5.5l-6 0L3 12zM15 5v5.5M17.5 10.5 14 21" />,
  clock: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5.3l3.5 2" />,
  history: <path d="M3.5 4.5V9H8M4 9a8.5 8.5 0 1 1-.4 4.5M12 7.5v4.8l3.2 1.9" />,
  pin: (
    <path d="M12 21.5c4.7-4.6 7-8.2 7-11.2a7 7 0 1 0-14 0c0 3 2.3 6.6 7 11.2ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
  ),
  copy: <path d="M9 9h11v11H9zM5.5 15H4V4h11v1.5" />,
  upload: <path d="M12 15.5V4M7 8.5 12 3.5l5 5M4 14.5V20h16v-5.5" />,
  receipt: <path d="M5 3v18l2.3-1.7L9.7 21l2.3-1.7 2.3 1.7 2.4-1.7L19 21V3zM8.5 8h7M8.5 12h7" />,
  back: <path d="m14.5 5-7 7 7 7" />,
  forward: <path d="m9.5 5 7 7-7 7" />,
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  check: <path d="m4.5 12.5 5 5L19.5 7" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  absent: (
    <path d="M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2.5 21c.5-4 3.3-6 7.5-6 1.2 0 2.3.2 3.2.5M16 16l5 5M21 16l-5 5" />
  ),
  eye: (
    <path d="M2 12c2.5-4.7 5.8-7 10-7s7.5 2.3 10 7c-2.5 4.7-5.8 7-10 7s-7.5-2.3-10-7ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
  ),
  eyeOff: (
    <path d="M2 12c2.5-4.7 5.8-7 10-7s7.5 2.3 10 7c-2.5 4.7-5.8 7-10 7s-7.5-2.3-10-7ZM4 20 20 4" />
  ),
  logout: <path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4" />,
  login: <path d="M10 4h9v16h-9M3 12h11M10 8l4 4-4 4" />,
  target: (
    <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 12h.01" />
  ),
  ticket: <path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2" />,
  chart: <path d="M4 20h16M6.5 16.5v-5M12 16.5V5M17.5 16.5V9" />,
  photo: <path d="M3.5 5h17v14h-17zM4 16.5l5-5 4.5 4.5 2.5-2.5 4 4M15.5 9h.01" />,
  megaphone: <path d="M4 10v5h3.5L18 20V5L7.5 10zM8 15l1.5 5.5h2.5L11 16.5M21 11v3" />,
  wallet: <path d="M3 6h16v3.5M3 6v13h18V9.5H3M16.5 14.3h.01" />,
  more: <path d="M4 7h16M4 12h16M4 17h16" />,
  search: <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 21 21" />,
  mail: <path d="M3 5.5h18v13H3zM3.5 6.5l8.5 7 8.5-7" />,
  shield: (
    <path d="M12 3 4.5 6v5.5c0 4.5 2.8 7.7 7.5 9.5 4.7-1.8 7.5-5 7.5-9.5V6zM8.8 12l2.2 2.2 4.2-4.4" />
  ),
  cake: <path d="M4 20.5V13h16v7.5zM4 16.5c2.7 2 5.3-1.5 8 0s5.3 2 8 0M12 13V8.5M12 5.5V4" />,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />,
  sun: (
    <path d="M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  ),
  instagram: (
    <path d="M8 3.5h8A4.5 4.5 0 0 1 20.5 8v8a4.5 4.5 0 0 1-4.5 4.5H8A4.5 4.5 0 0 1 3.5 16V8A4.5 4.5 0 0 1 8 3.5ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 7h.01" />
  ),
  whatsapp: (
    <path d="M4 20l1.2-4.2A8.5 8.5 0 1 1 8.5 19zM9 8.5c0 3.5 3 6.5 6.5 6.5l.5-2-2-1-1 1c-1-.4-1.8-1.2-2.2-2.2l1-1-1-2z" />
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden>
      {ICONS[name]}
    </svg>
  );
}
