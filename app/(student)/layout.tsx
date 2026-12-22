import { StudentFrame } from "@/components/StudentFrame";

export const dynamic = "force-dynamic";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <StudentFrame>{children}</StudentFrame>;
}
