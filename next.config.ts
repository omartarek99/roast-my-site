import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Set NEXT_PUBLIC_BASE_PATH=/roast to mount under another site; needs a rebuild.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH?.replace(/\/$/, "") || undefined,
  cacheComponents: true,
  partialPrefetching: true,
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
