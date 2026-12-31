"use client";

import { startTransition, type MouseEvent } from "react";
import { saveTheme } from "@/shared/lib/save-theme";
import { readTheme } from "@/shared/lib/theme";
import { Icon } from "./icon";

function changeTheme() {
  const root = document.documentElement;
  const device = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const theme = (readTheme(root.dataset.theme) ?? device) === "dark" ? "light" : "dark";
  root.dataset.theme = theme;
  // Without a connection, only the choice is not saved.
  startTransition(() => saveTheme(theme).catch(() => {}));
}

/** The new mode opens in a circle from the button. */
function revealTheme({ currentTarget }: MouseEvent<HTMLButtonElement>) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Older browsers change it at once.
  if (calm || !("startViewTransition" in document)) return changeTheme();
  const { x, y, width, height } = currentTarget.getBoundingClientRect();
  const { style } = document.documentElement;
  style.setProperty("--reveal-x", `${x + width / 2}px`);
  style.setProperty("--reveal-y", `${y + height / 2}px`);
  // Another click in the middle skips the rest, which is not an error.
  document.startViewTransition(changeTheme).ready.catch(() => {});
}

export function ThemeButton() {
  return (
    <button type="button" aria-label="Cambiar entre modo claro y oscuro" onClick={revealTheme}>
      {/* The styles show the one of the mode that a click opens. */}
      <Icon name="moon" />
      <Icon name="sun" />
    </button>
  );
}
