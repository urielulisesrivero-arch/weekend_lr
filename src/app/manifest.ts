import type { MetadataRoute } from "next";
import { SHOP_NAME } from "@/shared/components/logo";

/** Lets people install the site as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    start_url: "/",
    name: SHOP_NAME,
    short_name: "Weekend",
    description: "Reserva tu turno en la barbería y suma puntos.",
    lang: "es",
    display: "standalone",
    // The color of the icon, for the screen that shows while the app opens.
    background_color: "#f5f4f2",
    // The header in light mode. Each page then gives the color of the chosen mode.
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      // Android cuts this one to the shape of its other icons.
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
