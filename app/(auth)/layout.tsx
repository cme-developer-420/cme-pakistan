import { Wordmark } from "@/components/Wordmark";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="auth-card card">
        <div className="auth-brand"><Wordmark /></div>
        {children}
      </div>
    </div>
  );
}
