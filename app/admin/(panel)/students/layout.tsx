import { requireAdmin } from "@/lib/auth/admin";

/** Role check BEFORE the loading skeleton streams, so other team roles get a real HTTP 404 (the pages check again). */
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireAdmin(["operations", "superadmin"]);
  return children;
}
