import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { SubjectList } from "@/components/SubjectList";
import { StatePill, subjectStyle } from "@/components/ui";
import { countLine, getCatalog } from "@/lib/student/catalog";
import { getProgressRows, topicState } from "@/lib/student/progress";

export default async function BlockPage({ params, searchParams }: { params: Promise<{ blockId: string }>; searchParams: Promise<{ module?: string; subject?: string }> }) {
  const { blockId } = await params; const sp = await searchParams;
  const [cat, rows] = await Promise.all([getCatalog(), getProgressRows()]);
  const block = cat.blocks.find((b) => b.id === blockId);
  if (!block) notFound();
  const modules = cat.modules.filter((m) => m.block_id === blockId);
  const mod = modules.find((m) => m.id === sp.module) ?? modules[0];
  const subject = mod && cat.subjects.find((s) => s.module_id === mod.id && s.id === sp.subject);
  const topics = subject ? cat.topics.filter((t) => t.subject_id === subject.id) : [];
  return (
    <>
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/browse">Curriculum</Link><Icon name="chev" size={13} />{subject ? <><Link href={`/browse/${blockId}?module=${mod.id}`}>{block.title}, {mod.title}</Link><Icon name="chev" size={13} /><b>{subject.title}</b></> : <b>{block.title}</b>}</nav>
      <h1>{subject ? `${subject.title} in ${mod.title}` : block.title}</h1>
      {!subject && modules.length > 1 && (
        <nav className="tabs" aria-label="Modules" style={{ marginTop: 16 }}>
          {modules.map((m) => <Link key={m.id} href={`/browse/${blockId}?module=${m.id}`} aria-current={m.id === mod?.id ? "page" : undefined}>{m.title}</Link>)}
        </nav>)}
      {subject ? (
        <div className="contents" style={{ marginTop: 20 }}>
          {topics.length === 0 && <p className="contents-later">Topics are being prepared.</p>}
          {topics.map((t) => (
            <Link key={t.id} href={`/topic/${t.id}`} className="contents-row" style={{ ["--spine" as string]: subjectStyle(subject.title).color }}>
              <span className="grow"><b>{t.title}</b><small>{countLine(cat.countOf(t.id)) || "Notes and MCQs are being prepared"}</small></span>
              <StatePill state={topicState(cat, rows, t.id)} />
              <Icon name="chev" size={17} />
            </Link>))}
        </div>
      ) : mod ? <div style={{ marginTop: modules.length > 1 ? 0 : 20 }}><SubjectList cat={cat} rows={rows} moduleId={mod.id} /></div>
        : <p className="muted">Modules are being prepared.</p>}
    </>
  );
}
