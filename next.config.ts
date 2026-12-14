import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Every page is per-user (signed-in data), so default instant-navigation validation can only warn. The (app)/loading.tsx
  // boundary gives the real instant navigation; validation runs only where a segment opts in with `export const instant`.
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  // PDF rendering runs in Node (route handlers); fonts are read from disk at runtime.
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: { "/api/pdf/**": ["./src/assets/fonts/**"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
