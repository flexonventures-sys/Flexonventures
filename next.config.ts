import type { NextConfig } from "next";
import fx from "./lib/fx/routes.json";

// Photos and promo videos live in FLEXON's file storage (bucket fx-media); pages load them same-origin at /media.
const storage = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/$/, "");
const media = storage ? [{ source: "/media/:path*", destination: `${storage}/storage/v1/object/public/fx-media/:path*` }] : [];

// One domain (handover L-01). The FLEXON web app (flexon-frontend's static export, synced into public/ by
// scripts/sync-fx.mjs) is the whole front end: the FLEXON home /, FLEXON PLAY /play, the organiser view /organiser,
// the referee view /ref and the team owner view /owner. Its backend is /api/v1 (lib/fx). The pages are served
// from public/ through these rewrites, the way the export's nginx routes.conf serves them.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), screen-wake-lock=(self)" },
];
const noStore = [{ key: "Cache-Control", value: "no-cache" }];

const config: NextConfig = {
  reactStrictMode: true,
  // The repo also holds flexon-frontend/package-lock.json: trace from this app, not a parent folder.
  outputFileTracingRoot: process.cwd(),
  async rewrites() {
    return { beforeFiles: [...media, ...fx.routes], afterFiles: [], fallback: [] };
  },
  async redirects() {
    return [
      { source: "/hub", destination: "/", permanent: true },
      // The earlier views moved into the web app.
      { source: "/console", destination: "/organiser", permanent: false },
      { source: "/console/:path*", destination: "/organiser", permanent: false },
      { source: "/t/:code", destination: "/play/t/:code", permanent: false },
      { source: "/scoreboard/:code", destination: "/play/match/:code", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The web app's pages: its policy, and never a stale shell (the hashed scripts they load are immutable).
      ...fx.routes.map((r) => ({ source: r.source, headers: [{ key: "Content-Security-Policy", value: fx.csp }, ...noStore] })),
      { source: "/_expo/static/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/assets/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // The PDF and picture readers for IV-AI: large, and fetched only when a handbook is read.
      { source: "/vendor/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/sw.js", headers: noStore },
      { source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/organiser/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
      { source: "/ref/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/owner/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default config;
