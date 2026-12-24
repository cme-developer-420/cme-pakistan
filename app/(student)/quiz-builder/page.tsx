import Link from "@/components/Link";
import { SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import { Tabs } from "@/components/Tabs";
import { Blank, PageHead } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, plural } from "@/lib/student/catalog";
import { modulesOf } from "@/lib/student/scope";
import { pktDay } from "@/lib/time";
import { saveTemplate, type QuizConfig } from "./actions";
import { QuizForm } from "./QuizForm";

type Past = { id: string; mode: string; config: Partial<QuizConfig>; question_ids: string[]; started_at: string; finished_at: string | null };

/** Quiz Builder: content tree on the left, configuration on the right; My quizzes and Saved templates behind the two buttons. */
export default async function QuizBuilder({ searchParams }: { searchParams: Promise<{ view?: string; from?: string }> }) {
  const [sp, v] = await Promise.all([searchParams, requireViewer(), getCatalog()]), free = v.plan === "free", view = sp.view === "quizzes" || sp.view === "templates" ? sp.view : null;
  const sb = await createClient();
  const [cat, { data: rows }, { data: facets }] = await Promise.all([
    getCatalog(),
    sb.from("quiz_sessions").select("id,mode,config,question_ids,started_at,finished_at").eq("area", "quiz_builder").order("started_at", { ascending: false }).limit(100), // RLS: own sessions only
    (free ? createAdminClient() : sb).from("mcqs").select("difficulty,has_image").eq("status", "published").or("difficulty.not.is.null,has_image.eq.true").limit(5000),
  ]);
  const past = (rows ?? []) as Past[], from = past.find((p) => p.id === sp.from)?.config ?? {};
  const levels = [...new Set((facets ?? []).map((f) => f.difficulty as string | null).filter((x) => !!x))].sort() as string[];
  const tree = cat.blocks.map((b) => ({ id: b.id, title: b.title, inside: modulesOf(cat, b.id).map((m) => ({ id: m.id, title: `${m.title} module`, inside: cat.subjects.filter((s) => s.module_id === m.id).map((s) => ({
    id: s.id, title: s.title, topics: cat.topics.filter((t) => t.subject_id === s.id).map((t) => ({ id: t.id, title: t.title, mcqs: cat.countOf(t.id).mcqs })).filter((t) => t.mcqs > 0) })) })) }));
  const ready = cat.topics.reduce((n, t) => n + cat.countOf(t.id).mcqs, 0);
  const names = (c: Partial<QuizConfig>) => { const t = (Array.isArray(c.topicIds) ? c.topicIds : []).flatMap((id) => cat.topics.find((x) => x.id === id)?.title ?? []); return t.length ? `${t.slice(0, 2).join(", ")}${t.length > 2 ? ` and ${t.length - 2} more` : ""}` : "Mixed topics"; };
  const list = view === "templates" ? past.filter((p) => p.config.saved) : past;
  return (
    <>
      <PageHead icon="target" title="Quiz Builder" text="One quiz from any block, module, subject or topic." />
      <Tabs label="Quiz Builder" at={view ?? "build"} items={[{ key: "build", label: "Build a quiz", icon: "pen", href: "/quiz-builder" }, { key: "quizzes", label: "My quizzes", icon: "clock", count: past.length, href: "/quiz-builder?view=quizzes" }, { key: "templates", label: "Saved templates", icon: "bookmark", count: past.filter((p) => p.config.saved).length, href: "/quiz-builder?view=templates" }]} />
      {view ? (
        <section key={view} className="card" aria-label={view === "templates" ? "Saved templates" : "My quizzes"}>
          {list.length === 0 ? (view === "templates" ? <Blank icon="bookmark" title="No templates yet">Open My quizzes and save one: its choices are ready for the next quiz.</Blank> : <Blank icon="clock" title="You have not built a quiz yet">Every quiz you create is kept here, with its results.</Blank>)
            : <ul className="lines">{list.map((p) => (
              <li key={p.id}><Icon name={p.mode === "tutor" ? "cap" : "checkfile"} size={21} /><span className="grow"><b>{names(p.config)}</b><small>{`${plural(p.question_ids.length, "MCQ")}, ${p.mode === "tutor" ? "Tutor" : "Practice"} mode, ${pktDay(p.started_at)}`}</small></span>
                {Array.isArray(p.config.topicIds) && <form action={saveTemplate}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="on" value={p.config.saved ? "0" : "1"} /><SubmitButton className="link-btn" busy="Saving…">{p.config.saved ? "Remove template" : "Save as template"}</SubmitButton></form>}
                {view === "templates" ? <Link className="btn-ghost" href={`/quiz-builder?from=${p.id}`}>Use</Link> : <Link className="btn-ghost" href={`/session/${p.id}${p.finished_at ? "/result" : ""}`}>{p.finished_at ? "See results" : "Continue"}</Link>}</li>))}</ul>}
        </section>
      ) : (
        <>{!ready && <p className="notice info" role="status"><b>No MCQs are published yet.</b> You can look through the choices, and a quiz can be created once the first questions are here.</p>}
        <QuizForm key={sp.from} tree={tree} start={from} levels={levels} images={(facets ?? []).some((f) => f.has_image)} /></>)}
    </>);
}
