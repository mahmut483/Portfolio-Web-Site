import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  logging: {
    // Dev logs print Server Function arguments verbatim, which would put the Firebase ID token
    // from admin login into the terminal. Production never logs them.
    serverFunctions: false,
  },
  partialPrefetching: true,
  images: {
    // AVIF first (smallest), WebP for browsers without AVIF support
    formats: ["image/avif", "image/webp"],
    // 90 keeps the small text on the CV image crisp
    qualities: [75, 90],
  },
  // The Unity WebGL build ships gzip files named .unityweb. Declaring the encoding lets the
  // browser unpack them natively; the loader's JS fallback covers hosts that drop the header.
  headers() {
    return [
      {
        // Owner-only admin panel: never indexed. Not listed in robots.txt on purpose, since a
        // Disallow would stop Google from seeing this noindex and would advertise the path.
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        // Videos, posters and game files rarely change: cache for a day, then revalidate in the
        // background. HTML has a separate no-cache rule below so updates appear immediately.
        source: "/media/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        // The game and playable are embedded on /development and /playable-ad. Keep the bare
        // HTML files out of search results and revalidate them so game updates appear immediately.
        source: "/media/:path*/:file(.+\\.html)",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      {
        source: "/media/match3/game/Build/:file(.+\\.unityweb)",
        headers: [{ key: "Content-Encoding", value: "gzip" }],
      },
      {
        source: "/media/match3/game/Build/:file(.+\\.wasm\\.unityweb)",
        headers: [{ key: "Content-Type", value: "application/wasm" }],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/match3", destination: "/development", permanent: true },
      { source: "/charanim", destination: "/animations", permanent: true },
      { source: "/character-animations", destination: "/animations", permanent: true },
      { source: "/playablead", destination: "/playable-ad", permanent: true },
      { source: "/reels", destination: "/marketing-creatives", permanent: true },
      { source: "/marketing-videos", destination: "/marketing-creatives", permanent: true },
    ];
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
