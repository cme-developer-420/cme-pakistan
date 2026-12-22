import { Montserrat } from "next/font/google";
import { Wordmark } from "@/components/Wordmark";
import { WarmUp } from "./WarmUp";

const brand = Montserrat({ subsets: ["latin"], weight: ["400"], display: "swap", variable: "--font-brand" });

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`auth ${brand.variable}`}>
      <svg className="auth-bg" viewBox="0 0 2000 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <defs>
          <filter id="auth-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="70" /></filter>
          <pattern id="auth-dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#8fb4ff" /></pattern>
          <radialGradient id="auth-fade-tr" cx="85%" cy="10%" r="60%"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          <radialGradient id="auth-fade-bl" cx="30%" cy="95%" r="55%"><stop offset="0" stopColor="#fff" stopOpacity=".3" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          <mask id="auth-mask-tr"><rect width="2000" height="1000" fill="url(#auth-fade-tr)" /></mask>
          <mask id="auth-mask-bl"><rect width="2000" height="1000" fill="url(#auth-fade-bl)" /></mask>
        </defs>
        <circle cx="40" cy="300" r="230" fill="#1f63e0" opacity=".35" filter="url(#auth-blur)" />
        <circle cx="1880" cy="690" r="210" fill="#1f63e0" opacity=".3" filter="url(#auth-blur)" />
        <rect x="1300" y="0" width="700" height="420" fill="url(#auth-dots)" mask="url(#auth-mask-tr)" />
        <rect x="250" y="760" width="700" height="240" fill="url(#auth-dots)" mask="url(#auth-mask-bl)" />
        <g fill="none" stroke="#7fa8ff" strokeWidth="1.4">
          <path d="M-40 540 C 220 420 420 190 760 -30" opacity=".22" />
          <path d="M-40 610 C 260 470 470 240 830 -30" opacity=".12" />
          <path d="M1560 1030 C 1730 860 1870 720 2040 540" opacity=".22" />
          <path d="M1470 1030 C 1680 850 1840 740 2040 640" opacity=".12" />
        </g>
      </svg>

      <header className="auth-head">
        <Wordmark tone="cover" width={190} priority />
        <p className="auth-name">Clinicals Made Easy</p>
      </header>

      <WarmUp />
      <main className="auth-card">{children}</main>

      <footer className="auth-foot">{`© ${new Date().getFullYear()} Clinicals Made Easy`}</footer>
    </div>
  );
}
