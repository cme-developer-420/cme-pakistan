"use server";

import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createSession, mcqIdsForTopics, studentPools, MAX_SESSION } from "@/lib/student/start";

/** Quiz Builder: paid only. Picks from the EXISTING bank (never generates), across any blocks/modules/subjects/topics. */
export async function buildQuiz(fd: FormData) {
  const v = await requireViewer();
  if (v.plan === "free") redirect("/plans");
  const topicIds = [...new Set(fd.getAll("topic").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)))];
  const mode = fd.get("mode") === "practice" ? "practice" : "tutor";
  const pool = String(fd.get("pool") ?? "mix");
  const count = Math.max(1, Math.min(MAX_SESSION, parseInt(String(fd.get("count")), 10) || 20));
  if (!topicIds.length) redirect("/quiz-builder?error=" + encodeURIComponent("Tick at least one topic."));
  let ids = await mcqIdsForTopics(topicIds);
  const pools = await studentPools(v.id);
  if (pool === "new") ids = ids.filter((x) => !pools.seen.has(x));
  else if (pool === "wrong") ids = ids.filter((x) => pools.wrong.has(x));
  else if (pool === "bookmarked") ids = ids.filter((x) => pools.bookmarked.has(x));
  if (!ids.length) redirect("/quiz-builder?error=" + encodeURIComponent("No questions match those choices. Try another pool or more topics."));
  ids = ids.sort(() => Math.random() - 0.5).slice(0, count);
  const sid = await createSession(v.id, { ids, mode, area: "quiz_builder", config: { topics: topicIds.length, pool, count } });
  redirect(sid ? `/session/${sid}` : "/quiz-builder");
}
