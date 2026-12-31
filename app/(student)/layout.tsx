import { PreviewBar } from "@/components/PreviewBar";
import { StudentFrame } from "@/components/StudentFrame";
import { requireViewer } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { preview } = await requireViewer();
  return <>{preview && <PreviewBar plan={preview} />}<StudentFrame>{children}</StudentFrame></>;
}
