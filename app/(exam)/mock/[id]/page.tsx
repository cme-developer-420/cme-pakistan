import { notFound, redirect } from "next/navigation";
import { Banner, Crumbs } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCatalog, placesOf } from "@/lib/student/catalog";
import { loadQuestions, type AnswerState } from "@/lib/student/quiz";
import { nowMs } from "@/lib/time";
import { gradeMock } from "@/lib/student/mock-actions";
import { Runner } from "../../Runner";

export default async function MockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await requireViewer();
  if (v.plan === "free") redirect("/plans");
  const { data: s } = await createAdminClient().from("mock_sessions").select("*, mock_exams(title)").eq("id", id).eq("student_id", v.id).maybeSingle();
  if (!s) notFound();
  if (s.submitted_at) redirect(`/mock/${id}/result`);
  const remaining = new Date(s.deadline_at).getTime() - nowMs();           // SERVER clock
  if (remaining <= 0) { await gradeMock(id); redirect(`/mock/${id}/result`); } // time is up: graded as-is
  const items = await loadQuestions(s.question_ids);
  if (!items.length) notFound(); // every question of it is closed now
  const answers = (s.answers ?? {}) as Record<string, AnswerState>;
  const places = placesOf(await getCatalog(), items.map((i) => i.topicId)), title = (s.mock_exams as { title: string } | null)?.title ?? "Mock exam";
  return (
    <>
      <Crumbs items={[["Mock Exams", "/mocks"]]} />
      <Banner title={title} of={Object.values(places)[0]?.mod} text="No notes and no help until you submit. Every answer is saved as you choose it." />
      <Runner sessionId={id} mode="mock" area="mock" items={items} initial={answers} revealed={{}} bookmarked={[]} flagged={s.flagged ?? []} startedAgoMs={0} remainingMs={remaining} places={places} />
    </>);
}
