import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Small logo sizes (sidebar 176px, mobile header 124px) get a close image instead of the next big one.
  // Pages that moved: Tutor mode starts inside Quiz Builder, textbook chapters became Master Notes.
  redirects: async () => [
    { source: "/tutor", destination: "/quiz-builder", permanent: false },
    { source: "/read/chapter/:id", destination: "/notes", permanent: false },
  ],
  // Files of the PDF reader: the version is in the address, so a browser keeps them.
  headers: async () => [{ source: "/pdfjs/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }],
  // The Word template is read from disk by its download route.
  outputFileTracingIncludes: { "/admin/content/mcqs/import/template": ["./lib/admin/mcq-template.docx"] },
  images: { qualities: [75, 85, 92], imageSizes: [32, 48, 64, 96, 128, 160, 192, 256, 320, 384, 480] },
  // Admin PDF uploads go through server actions (limit enforced again in lib/pdf.ts).
  // A menu page fetched early (components/NavPulse.tsx) stays good for two minutes.
  experimental: { serverActions: { bodySizeLimit: "45mb" }, staleTimes: { static: 120 } },
};

export default config;
