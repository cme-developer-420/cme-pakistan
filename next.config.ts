import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Admin PDF uploads go through server actions (limit enforced again in lib/pdf.ts).
  experimental: { serverActions: { bodySizeLimit: "45mb" } },
};

export default config;
