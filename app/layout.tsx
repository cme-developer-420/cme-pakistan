import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "./student.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: "CME Pakistan",
  description: "Clinicals Made Easy — study platform for medical students in Pakistan.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#021a40" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
