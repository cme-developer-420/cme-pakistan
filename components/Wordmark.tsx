import Image from "next/image";
import logo from "@/public/brand/logo.png";
import logoWhite from "@/public/brand/logo-white.png";

/** CME logo. "navy" = on the navy sidebars (white letters), "light" = on white/cream backgrounds. */
export function Wordmark({ tone = "navy", width = 132, priority = false }: { tone?: "navy" | "light"; width?: number; priority?: boolean }) {
  return (
    <div className="wordmark">
      <Image src={tone === "navy" ? logoWhite : logo} alt="CME Pakistan" width={width} priority={priority} />
    </div>
  );
}
