import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  redirects() {
    return ["", "/hi"].flatMap((prefix) => [
      { source: prefix + "/index.html", destination: prefix || "/", permanent: true },
      { source: prefix + "/privacy-policy", destination: prefix + "/privacy", permanent: true },
      { source: prefix + "/terms-and-conditions", destination: prefix + "/terms", permanent: true },
    ]);
  },
  turbopack: {
    root: path.resolve(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
