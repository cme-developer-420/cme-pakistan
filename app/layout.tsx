import type { Metadata, Viewport } from "next";
import { Inter, Red_Hat_Display } from "next/font/google";
import "./globals.css";
import "./student.css";
import "./feel.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
/** Headings and figures. */
const display = Red_Hat_Display({ subsets: ["latin"], display: "swap", variable: "--font-display" });

export const metadata: Metadata = {
  title: "CME Pakistan",
  description: "Clinicals Made Easy — study platform for medical students in Pakistan.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#021a40" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
