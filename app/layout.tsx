import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CME Pakistan",
  description: "Clinicals Made Easy — study platform for medical students in Pakistan.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b2160" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
