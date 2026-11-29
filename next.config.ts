import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // native modules: keep them out of the bundle (better-sqlite3 locally, libsql for the hosted Turso replica).
  serverExternalPackages: ["better-sqlite3", "libsql"],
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
