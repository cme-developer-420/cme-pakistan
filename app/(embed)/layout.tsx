import { requireViewer } from "@/lib/auth/session";

/** Bare layout for panels embedded inside the MCQ runner (no sidebar, no robot). */
export default async function EmbedLayout({ children }: { children: React.ReactNode }) {
  await requireViewer();
  return <div className="embed-body">{children}</div>;
}
