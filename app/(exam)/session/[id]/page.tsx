import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { nowMs } from "@/lib/time";
import { loadKeys, loadQuestions, type AnswerState } from "@/lib/student/quiz";
import { Banner, Crumbs, listWords, type IconName } from "@/components/ui";
import { getCatalog, placeOf, placesOf } from "@/lib/student/catalog";
import { Runner } from "../../Runner";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await requireViewer();
  const sb = await createClient();
  const { data: s } = await sb.from("quiz_sessions").select("*").eq("id", id).maybeSingle(); // RLS: own sessions only
  if (!s) notFound();
  if (s.finished_at) redirect(`/session/${id}/result`);
  const items = await loadQuestions(s.question_ids);
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  // Tutor: keys only for questions ALREADY answered (restores the screen after a refresh). Practice: never.
  const revealed: Record<string, { key: Awaited<ReturnType<typeof loadKeys>>[string]; chosen: string }> = {};
  if (s.mode === "tutor") {
    const answered = items.filter((i) => answers[i.id]?.o).map((i) => i.id);
    const keys = await loadKeys(answered);
    for (const a of answered) revealed[a] = { key: keys[a], chosen: answers[a].o! };
  }
  const { data: bm } = await sb.from("bookmarks").select("target_id").eq("student_id", v.id).eq("target_type", "mcq").in("target_id", s.question_ids);
  const cat = await getCatalog(), places = placesOf(cat, items.map((i) => i.topicId)), tutor = s.mode === "tutor", one = Object.keys(places).length === 1 ? placeOf(cat, Object.keys(places)[0]) : null;
  const mods = [...new Set(Object.values(places).map((x) => x.mod))], subjects = [...new Set(Object.values(places).map((x) => x.subject))], built = s.area === "quiz_builder";
  const chips: [IconName, string][] = [["cap", v.year || "1st year MBBS"], ["layers", listWords(mods.slice(0, 3))], ["list", one ? one.topic.title : `${Object.keys(places).length} topics`], ["chart", "Explained after each answer"]];
  const trail: [string, string?][] = built ? [["Quiz Builder", "/quiz-builder"], [tutor ? "Tutor Mode" : "Practice Mode"]]
    : one ? [["MCQ Bank", "/qbank"], [one.block.title, `/qbank?block=${one.block.id}`], [one.mod.title, `/qbank?module=${one.mod.id}`], [one.subject.title, `/qbank?subject=${one.subject.id}`], [one.topic.title]] : [["MCQ Bank", "/qbank"], [tutor ? "Tutor Mode" : "Practice Mode"]];
  return (
    <>
      <Crumbs items={trail} />
      {tutor ? <Banner title="Tutor Mode" of={subjects.length === 1 ? subjects[0] : mods[0]} text="One question at a time, explained as soon as you answer, with the notes beside it." chips={chips.filter(([, t]) => t)} />
        : <Banner title="Practice Mode" icon="target" hero="practice" text={one ? `${one.block.title}, ${one.mod.title}, ${one.subject.title}` : listWords(mods.slice(0, 3))} />}
      <Runner sessionId={id} mode={s.mode} items={items} initial={answers} revealed={revealed}
        bookmarked={(bm ?? []).map((b) => b.target_id)} flagged={Object.entries(answers).filter(([, a]) => a.f).map(([k]) => k)}
        startedAgoMs={nowMs() - new Date(s.started_at).getTime()} remainingMs={null} aiLocked={v.plan === "free"} places={places} />
    </>
  );
}
