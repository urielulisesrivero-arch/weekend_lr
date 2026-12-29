"use client";

import { startTransition } from "react";
import { saveTheme } from "@/shared/lib/save-theme";
import { readTheme } from "@/shared/lib/theme";
import { Icon } from "./icon";

function changeTheme() {
  const root = document.documentElement;
  const device = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const theme = (readTheme(root.dataset.theme) ?? device) === "dark" ? "light" : "dark";
  // The page changes at once. Without a connection, only the choice is not saved.
  root.dataset.theme = theme;
  startTransition(() => saveTheme(theme).catch(() => {}));
}

export function ThemeButton() {
  return (
    <button type="button" aria-label="Cambiar entre modo claro y oscuro" onClick={changeTheme}>
      {/* The styles show the one of the mode that a click opens. */}
      <Icon name="moon" />
      <Icon name="sun" />
    </button>
  );
}
