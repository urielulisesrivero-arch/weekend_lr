import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  redirects: async () => [{ source: "/admin", destination: "/admin/bookings", permanent: false }],
  headers: async () => [
    {
      // Their address has a version, so browsers do not need to ask for them again.
      source: "/cortes-360/img/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    },
  ],
};

export default nextConfig;
