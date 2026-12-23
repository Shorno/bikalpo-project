import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const appRoot = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(appRoot, "../..");

const nextConfig: NextConfig = {
  /* config options here */

  reactCompiler: true,
  output: "standalone",
  turbopack: {
    root: workspaceRoot,
  },
  allowedDevOrigins: [
    "warehouse.bikalpo.localhost",
    "bikalpo.localhost",
    "shop.bikalpo.localhost",
    "b2b.bikalpo.localhost",
    "delivery.bikalpo.localhost",
    "sales.bikalpo.localhost",
  ],
  experimental: {
    authInterrupts: true,
    // Dev only. Turbopack's saved cache never cleaned itself up here ("Compaction failed" in the log): it reached
    // 51 GB on disk and the dev server used 8 GB of memory. Without it, pages compile again after a restart.
    turbopackFileSystemCacheForDev: false,
    // Dev only. With the debug channel on, a page reloaded by the browser's Back/Forward from its HTTP cache waits
    // for a debug stream tied to a request the dev server has already dropped, so React never hydrates (blank
    // dashboard, dead sliders). Production builds never use the debug channel.
    reactDebugChannel: false,
  },
  images: {
    remotePatterns: [
      {
        hostname: "res.cloudinary.com",
      },
      {
        hostname: "images.unsplash.com",
      },
      {
        hostname: "upload.wikimedia.org",
      },
      {
        hostname: "api.qrserver.com",
      },
      {
        hostname: "placehold.co",
      },
      {
        hostname: "seeklogo.com",
      },
      {
        hostname: "meghnagroup.biz",
      },
      {
        hostname: "encrypted-tbn0.gstatic.com",
      },
      {
        hostname: "png.pngtree.com",
      },
      {
        hostname: "img.freepik.com",
      },
      {
        hostname: "lh3.googleusercontent.com",
      },
    ],
    contentDispositionType: "inline",
  },
};

export default nextConfig;
