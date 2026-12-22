import { Plate } from "@/components/Plate";
import { Wordmark } from "@/components/Wordmark";
import { WarmUp } from "./WarmUp";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth">
      <Plate of="Respiratory" className="auth-bg right" />
      <Plate of="Foundation" className="auth-bg left" />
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
