import Image from "next/image";
import logo from "@/public/brand/logo.png";
import logoWhite from "@/public/brand/logo-white.png";
import logoCover from "@/public/brand/logo-navy.png";

/** CME logo. "navy" = on the navy sidebars (white letters), "light" = on white/cream backgrounds,
 *  "cover" = the full-colour logo with its white pages, for the large navy sign-in screen. */
export function Wordmark({ tone = "navy", width = 132, priority = false }: { tone?: "navy" | "light" | "cover"; width?: number; priority?: boolean }) {
  return (
    <div className="wordmark">
      <Image
        src={tone === "navy" ? logoWhite : tone === "cover" ? logoCover : logo}
        alt="CME Pakistan"
        width={width}
        priority={priority}
        // the sign-in logo is shown 300–446px wide on desktop and up to 260px on phones (globals.css .auth-head)
        sizes={tone === "cover" ? "(max-width: 640px) min(260px, 72vw), 446px" : undefined}
      />
    </div>
  );
}
