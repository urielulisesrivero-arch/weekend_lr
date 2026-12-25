"use client";

import { readTheme, THEME_COOKIE } from "@/shared/lib/theme";

const YEAR = 60 * 60 * 24 * 365;

function changeTheme() {
  const root = document.documentElement;
  const device = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const theme = (readTheme(root.dataset.theme) ?? device) === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  // The server reads it to send the next pages in this mode from the start.
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${YEAR}; samesite=lax`;
}

export function ThemeButton() {
  return (
    <button type="button" aria-label="Cambiar entre modo claro y oscuro" onClick={changeTheme}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path
          fillRule="evenodd"
          d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2.25v15.5a7.75 7.75 0 0 1 0-15.5Z"
        />
      </svg>
    </button>
  );
}
