import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Auth-gated collation app: every role route reads cookies/session.
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
