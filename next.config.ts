import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  // Database-driven app: keep classic request-time rendering (no cache components)
  cacheComponents: false,
  // Emit .next/standalone for production Docker deploys (see Dockerfile / DEPLOY.md);
  // plain `next start` still works unchanged.
  output: "standalone",
  // The preview gateway 301s "/dashboard" -> "/dashboard/" while Next.js would
  // 308 it back to "/dashboard" -> infinite redirect loop (ERR_TOO_MANY_REDIRECTS).
  // Serve both forms instead of canonicalizing the trailing slash.
  skipTrailingSlashRedirect: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
