"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { audit } from "@/lib/audit";

export type MockMsg = { error?: string };

/** Scope labels: "Block A", "Block A › Foundation", "Block A › Foundation › Physiology". */
export async function scopeOptions(): Promise<{ label: string; topicIds: string[] }[]> {
  await requireAdmin(["author", "reviewer", "superadmin"]); // an exported action: it can be called without the page
  const { data } = await createAdminClient().from("topics")
    .select("id, subjects(title, modules(title, blocks(title)))").neq("status", "hidden").limit(5000);
  type R = { id: string; subjects: { title: string; modules: { title: string; blocks: { title: string } } } };
  const map = new Map<string, string[]>();
  for (const t of (data ?? []) as unknown as R[]) {
    const b = t.subjects.modules.blocks.title, m = t.subjects.modules.title, s = t.subjects.title;
    for (const l of [b, `${b} › ${m}`, `${b} › ${m} › ${s}`]) map.set(l, [...(map.get(l) ?? []), t.id]);
  }
  return [...map.entries()].map(([label, topicIds]) => ({ label, topicIds })).sort((a, b) => a.label.localeCompare(b.label));
}

export async function createMock(_: MockMsg, fd: FormData): Promise<MockMsg> {
  const me = await requireAdmin(["author", "superadmin"]);
  const title = String(fd.get("title") ?? "").trim();
  const count = parseInt(String(fd.get("count")), 10), minutes = parseInt(String(fd.get("minutes")), 10);
  if (!title) return { error: "Please name the mock exam." };
  if (!(count >= 1 && count <= 300) || !(minutes >= 1 && minutes <= 600)) return { error: "Check the number of questions (1–300) and the time (1–600 minutes)." };
  const db = createAdminClient();
  const scope = (await scopeOptions()).find((s) => s.label === String(fd.get("scope") ?? "").trim());
  let ids: string[] = [];
  if (fd.get("method") === "manual") {
    const codes = String(fd.get("ids") ?? "").split(/[\s,;]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
    const { data } = await db.from("mcqs").select("id, public_id").in("public_id", codes).eq("status", "published");
    const found = new Map((data ?? []).map((d) => [d.public_id, d.id]));
    const missing = codes.filter((c) => !found.has(c));
    if (missing.length) return { error: `These are not published questions: ${missing.slice(0, 8).join(", ")}` };
    ids = codes.map((c) => found.get(c)!);
    if (ids.length !== count) return { error: `You listed ${ids.length} questions but asked for ${count}.` };
  } else {
    if (!scope) return { error: "Please pick the scope from the list." };
    const { data } = await db.from("mcqs").select("id").eq("status", "published").in("topic_id", scope.topicIds).limit(5000);
    const pool = (data ?? []).map((d) => d.id);
    if (pool.length < count) return { error: `Only ${pool.length} published questions exist in “${scope.label}”, but ${count} were asked for.` };
    ids = pool.sort(() => Math.random() - 0.5).slice(0, count);
  }
  const { data: mock, error } = await db.from("mock_exams").insert({
    title, scope: { label: scope?.label ?? "Hand-picked", method: fd.get("method") === "manual" ? "manual" : "auto" },
    question_count: ids.length, time_limit_minutes: minutes, author_id: me.id, status: "draft",
  }).select("id").single();
  if (error || !mock) return { error: "Could not save the mock exam." };
  await db.from("mock_exam_questions").insert(ids.map((mcq_id, i) => ({ mock_id: mock.id, mcq_id, position: i + 1 })));
  await audit(me.id, "mock.created", "mock_exams", mock.id, { questions: ids.length });
  if (fd.get("intent") === "submit") await db.from("mock_exams").update({ status: "waiting_for_checking" }).eq("id", mock.id);
  redirect("/admin/content/mocks?created=1");
}

export async function mockLifecycle(fd: FormData) {
  await requireAdmin(["author", "superadmin"]);
  const id = String(fd.get("id")), op = String(fd.get("op"));
  const next: Record<string, [string[], string]> = {
    hide: [["published"], "hidden"], unhide: [["hidden"], "published"], remove: [["draft", "waiting_for_checking", "published", "hidden"], "removed"],
    recall: [["waiting_for_checking"], "draft"], submit: [["draft"], "waiting_for_checking"],
  };
  const db = createAdminClient();
  const { data: m } = await db.from("mock_exams").select("status").eq("id", id).single();
  if (m && next[op]?.[0].includes(m.status)) await db.from("mock_exams").update({ status: next[op][1] }).eq("id", id);
  revalidatePath("/admin/content/mocks");
}
