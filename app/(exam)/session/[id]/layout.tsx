import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Ownership check BEFORE the loading skeleton streams: someone else's session is a real HTTP 404 (RLS: own sessions only). */
export default async function SessionLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await (await createClient()).from("quiz_sessions").select("id").eq("id", id).maybeSingle();
  if (!data) notFound();
  return children;
}
