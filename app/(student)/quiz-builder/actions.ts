"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/student/catalog";
import { createSession, mcqIdsForTopics, studentPools, MAX_SESSION } from "@/lib/student/start";

export type QuizConfig = { topicIds: string[]; count: number; mode: "tutor" | "practice"; pool: string; levels: string[]; random: boolean; images: boolean; saved?: boolean };

const UUID = /^[0-9a-f-]{36}$/;
export type QuizReply = { gate?: true; error?: string };

/** Quiz Builder: paid only. Picks from the EXISTING bank (never generates), across any blocks/modules/subjects/topics. */
export async function buildQuiz(_: QuizReply, fd: FormData): Promise<QuizReply> {
  const v = await requireViewer();
  if (v.plan === "free") return { gate: true }; // before anything is read or created
  const visible = new Set((await getCatalog()).topics.map((t) => t.id));
  const cfg: QuizConfig = {
    topicIds: [...new Set(fd.getAll("topic").map(String).filter((x) => visible.has(x)))],
    count: Math.max(1, Math.min(MAX_SESSION, parseInt(String(fd.get("count")), 10) || 20)),
    mode: fd.get("mode") === "practice" ? "practice" : "tutor", pool: String(fd.get("pool") ?? "mix").slice(0, 12),
    levels: fd.getAll("level").map((x) => String(x).slice(0, 40)).slice(0, 12), random: fd.get("random") === "on", images: fd.get("images") === "on",
  };
  if (!cfg.topicIds.length) return { error: "Tick at least one topic that has MCQs." };
  let ids = await mcqIdsForTopics(cfg.topicIds, { levels: cfg.levels, images: cfg.images });
  const pools = await studentPools(v.id);
  if (cfg.pool === "new") ids = ids.filter((x) => !pools.seen.has(x));
  else if (cfg.pool === "wrong") ids = ids.filter((x) => pools.wrong.has(x));
  else if (cfg.pool === "bookmarked") ids = ids.filter((x) => pools.bookmarked.has(x));
  if (!ids.length) return { error: "No questions match those choices. Try more topics, or all questions." };
  // The set is always drawn at random; without "Randomize" it is then asked in curriculum order.
  const drawn = new Set([...ids].sort(() => Math.random() - 0.5).slice(0, cfg.count));
  const set = cfg.random ? [...drawn] : ids.filter((x) => drawn.has(x));
  const sid = await createSession(v.id, { ids: set, mode: cfg.mode, area: "quiz_builder", config: cfg });
  if (!sid) return { error: "The quiz could not be started. Please try again in a minute." };
  redirect(`/session/${sid}`);
}

/** Keep, or stop keeping, the choices of one of my own quizzes as a template. */
export async function saveTemplate(fd: FormData) {
  await requireViewer();
  const id = String(fd.get("id")), on = fd.get("on") === "1";
  if (!UUID.test(id)) return;
  const { data } = await (await createClient()).from("quiz_sessions").select("id,config").eq("id", id).eq("area", "quiz_builder").maybeSingle(); // RLS: own sessions only
  if (data) await createAdminClient().from("quiz_sessions").update({ config: { ...(data.config as object), saved: on } }).eq("id", id);
  revalidatePath("/quiz-builder");
}
