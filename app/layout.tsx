import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import "./student.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
/** Headings, chapter titles, prices and figures; has proper lining and tabular numerals. */
const display = Source_Serif_4({ subsets: ["latin"], display: "swap", variable: "--font-display", axes: ["opsz"] });

export const metadata: Metadata = {
  title: "CME Pakistan",
  description: "Clinicals Made Easy — study platform for medical students in Pakistan.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b2160" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
