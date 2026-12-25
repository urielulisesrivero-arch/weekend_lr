"use server";

import { cookies } from "next/headers";
import { readTheme, THEME_COOKIE, type Theme } from "./theme";

/** Next.js then sends the page again, which also gives the bar of the browser its new color. */
export async function saveTheme(value: Theme) {
  const theme = readTheme(value);
  if (!theme) return;
  // The server writes the cookie because Safari may forget in a week the ones written by a page.
  (await cookies()).set(THEME_COOKIE, theme, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}
