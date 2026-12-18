import { requireAdmin } from "@/lib/auth/admin";
import { ContentTabs } from "./ContentTabs";

export default async function ContentLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin(["author", "reviewer", "superadmin"]);
  return (
    <>
      <div className="page-head"><h1>Content</h1></div>
      <ContentTabs />
      {children}
    </>
  );
}
