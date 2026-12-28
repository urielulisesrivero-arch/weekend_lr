import type { NextConfig } from "next";

/** For every page and file. The policy of what a page can load is in src/proxy.ts. */
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  // Other sites do not see which page a link came from, only that it was this site.
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  // Two years. Browsers ignore it on a local server, which has no HTTPS.
  "Strict-Transport-Security": "max-age=63072000",
  // For the pages that do not go through the proxy, and for browsers without policies.
  "X-Frame-Options": "DENY",
};

const nextConfig: NextConfig = {
  // Without it, every answer says that the site uses Next.js.
  poweredByHeader: false,
  redirects: async () => [{ source: "/admin", destination: "/admin/bookings", permanent: false }],
  headers: async () => [
    {
      source: "/:path*",
      headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })),
    },
    {
      // Their address has a version, so browsers do not need to ask for them again.
      source: "/cortes-360/img/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    },
  ],
};

export default nextConfig;
