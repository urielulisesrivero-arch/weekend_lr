import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark, SHOP_NAME } from "@/shared/components/logo";
import "./globals.css";

// Next.js keeps a copy of the font, so visitors do not ask Google for it.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font" });

export const metadata: Metadata = {
  title: SHOP_NAME,
  description: "Reserva tu turno en la barbería y suma puntos.",
};

export const viewport: Viewport = { themeColor: "#141414" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={archivo.variable}>
      <body>
        <header className="site-header">
          <Link href="/" aria-label={SHOP_NAME}>
            <LogoMark />
            Weekend
          </Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
