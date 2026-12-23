import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Small logo sizes (sidebar 132px, mobile header 92px) get a close image instead of the next big one.
  images: { qualities: [75, 85, 92], imageSizes: [32, 48, 64, 96, 128, 160, 192, 256, 320, 384, 480] },
  // Admin PDF uploads go through server actions (limit enforced again in lib/pdf.ts).
  experimental: { serverActions: { bodySizeLimit: "45mb" } },
};

export default config;
