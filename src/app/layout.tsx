import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark, SHOP_NAME } from "@/shared/components/logo";
import { OfflineNotice } from "@/shared/components/offline-notice";
import { ThemeButton } from "@/shared/components/theme-button";
import { readTheme, THEME_COOKIE } from "@/shared/lib/theme";
import "./globals.css";

// Next.js keeps a copy of the font, so visitors do not ask Google for it.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font" });

export const metadata: Metadata = {
  title: { default: SHOP_NAME, template: "%s - Weekend" },
  description: "Reserva tu turno en la barbería y suma puntos.",
  // The name below the icon on an iPhone.
  appleWebApp: { title: "Weekend" },
};

const chosenTheme = async () => readTheme((await cookies()).get(THEME_COOKIE)?.value);

/** Gives the bar of the browser the color of the header. */
export async function generateViewport(): Promise<Viewport> {
  const colors = { light: "#ffffff", dark: "#211f1e" };
  const theme = await chosenTheme();
  if (theme) return { themeColor: colors[theme] };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: colors.light },
      { media: "(prefers-color-scheme: dark)", color: colors.dark },
    ],
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={archivo.variable} data-theme={await chosenTheme()}>
      <body>
        <header className="site-header">
          <Link href="/" aria-label={SHOP_NAME}>
            <LogoMark />
            Weekend
          </Link>
          <ThemeButton />
        </header>
        <OfflineNotice />
        <main>{children}</main>
      </body>
    </html>
  );
}
