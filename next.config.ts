import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // native modules: keep them out of the bundle (better-sqlite3 locally, libsql for the hosted Turso replica).
  serverExternalPackages: ["better-sqlite3", "libsql"],
  // browsers ask for /favicon.ico whatever the page links; serve the app icon instead of a 404
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon.svg" }];
  },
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
