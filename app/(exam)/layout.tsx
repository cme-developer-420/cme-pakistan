import { PreviewBar } from "@/components/PreviewBar";
import { requireStudent } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Tutor, Practice and Mock. The frame is chosen per session below, because Practice and Mock run without the AI Tutor. */
export default async function ExamLayout({ children }: { children: React.ReactNode }) {
  const { preview } = await requireStudent();
  return <>{preview && <PreviewBar plan={preview} />}{children}</>;
}
