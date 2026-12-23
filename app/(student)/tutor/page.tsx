import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/Icon";
import { TermPic } from "@/components/Pic";
import { Banner, Crumbs, subjectStyle } from "@/components/ui";
import { requireViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getCatalog, plural } from "@/lib/student/catalog";
import { idsIn, modulesOf } from "@/lib/student/scope";

/** "Tutor Mode" in the sidebar: back into the last Tutor session that is still open, else the start page of Tutor Mode.
 *  A subject opens its topics with Tutor mode already chosen. */
export default async function TutorMode() {
  const v = await requireViewer();
  const [cat, { data }] = await Promise.all([getCatalog(), (await createClient()).from("quiz_sessions").select("id").eq("student_id", v.id).eq("mode", "tutor").is("finished_at", null).order("started_at", { ascending: false }).limit(1).maybeSingle()]);
  if (data) redirect(`/session/${data.id}`);
  return (
    <><Crumbs items={[["Tutor Mode"]]} />
      <Banner title="Tutor Mode" icon="cap" text="One question at a time, explained as soon as you answer it, with your notes one tap away." />
      <h2 className="block-title">Choose a subject to start</h2>
      <div className="tutor-mods">{cat.blocks.flatMap((b) => modulesOf(cat, b.id).map((m) => (
        <section key={m.id} className="card" aria-label={m.title}><div className="card-pic"><TermPic of={m.title} sizes="(max-width: 900px) 100vw, 360px" /></div>
          <h3>{m.title}</h3><p className="sub">{b.title}</p>
          <ul>{cat.subjects.filter((s) => s.module_id === m.id).map((s) => { const n = idsIn(cat, { subject: s.id }).reduce((a, id) => a + cat.countOf(id).mcqs, 0), st = subjectStyle(s.title); return (
            <li key={s.id}><Link href={`/qbank?subject=${s.id}&pick=1&mode=tutor`}><span style={{ color: st.color, display: "grid" }}><Icon name={st.icon} size={18} /></span><b>{s.title}</b><small>{plural(n, "MCQ")}</small></Link></li>); })}</ul></section>)))}</div>
    </>);
}
