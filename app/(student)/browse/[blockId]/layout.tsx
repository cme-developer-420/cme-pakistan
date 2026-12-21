import { notFound } from "next/navigation";
import { getCatalog } from "@/lib/student/catalog";

/** Unknown block → real HTTP 404 before the loading skeleton streams (catalog is cached per request, shared with the page). */
export default async function BlockLayout({ children, params }: { children: React.ReactNode; params: Promise<{ blockId: string }> }) {
  const { blockId } = await params;
  if (!(await getCatalog()).blocks.some((b) => b.id === blockId)) notFound();
  return children;
}
