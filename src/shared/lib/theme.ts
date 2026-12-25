export type Theme = "light" | "dark";

/** Remembers the mode that a person chose. Without it, the site follows their device. */
export const THEME_COOKIE = "theme";

export function readTheme(value: string | undefined): Theme | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}
