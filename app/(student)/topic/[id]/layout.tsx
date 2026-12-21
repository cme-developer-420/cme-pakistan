import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/student/catalog";

/** Unknown topic → real HTTP 404 before the loading skeleton streams (catalog is cached per request, shared with the page). */
export default async function TopicLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await getCatalog()).topics.some((t) => t.id === id)) notFound();
  return children;
}
