import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { NodeEditor, ObjectivesEditor } from "./NodeForms";

type Topic = { id: string; title: string; position: number; status: string; learning_objectives: string[] };
type Subject = { id: string; title: string; position: number; status: string; topics: Topic[] };
type Module = { id: string; title: string; position: number; status: string; subjects: Subject[] };
type Block = { id: string; title: string; position: number; status: string; modules: Module[] };
type Year = { id: string; title: string; position: number; status: string; blocks: Block[] };

export default async function StructurePage() {
  const viewer = await requireAdmin(["author", "reviewer", "superadmin"]);
  const canEdit = viewer.role === "author" || viewer.role === "superadmin";
  const { data } = await createAdminClient().from("years")
    .select("id,title,position,status, blocks(id,title,position,status, modules(id,title,position,status, subjects(id,title,position,status, topics(id,title,position,status,learning_objectives))))")
    .order("position");
  const years = (data ?? []) as unknown as Year[];
  const byPos = <T extends { position: number; title: string }>(a: T[]) => [...a].sort((x, y) => x.position - y.position || x.title.localeCompare(y.title));
  return (
    <div className="stack">
      <p className="muted">Year → Block → Module → Subject → Topic. Every module has the same six subjects, including Minors. Hide instead of deleting when something has content.</p>
      {years.map((y) => (
        <section key={y.id} className="card">
          <h2 style={{ fontSize: 22 }}>{y.title}</h2>
          {canEdit && <NodeEditor level="year" id={y.id} title={y.title} position={y.position} status={y.status} />}
          {byPos(y.blocks).map((b) => (
            <details key={b.id} style={{ marginTop: 12 }}>
              <summary><b>{b.title}</b> {b.status === "hidden" && <span className="status-pill hidden">Hidden</span>}</summary>
              {canEdit && <NodeEditor level="block" id={b.id} title={b.title} position={b.position} status={b.status} />}
              {byPos(b.modules).map((m) => (
                <details key={m.id} style={{ marginLeft: 16, marginTop: 8 }}>
                  <summary><b>{m.title}</b> {m.status === "hidden" && <span className="status-pill hidden">Hidden</span>}</summary>
                  {canEdit && <NodeEditor level="module" id={m.id} title={m.title} position={m.position} status={m.status} />}
                  {byPos(m.subjects).map((s) => (
                    <details key={s.id} style={{ marginLeft: 16, marginTop: 8 }}>
                      <summary>{s.title} <span className="muted">· {s.topics.length} topics</span></summary>
                      {canEdit && <NodeEditor level="subject" id={s.id} title={s.title} position={s.position} status={s.status} />}
                      {byPos(s.topics).map((t) => (
                        <details key={t.id} style={{ marginLeft: 16, marginTop: 6 }}>
                          <summary>{t.title} {t.status === "hidden" && <span className="status-pill hidden">Hidden</span>}</summary>
                          {canEdit && <NodeEditor level="topic" id={t.id} title={t.title} position={t.position} status={t.status} canDelete={viewer.role === "superadmin"} />}
                          {canEdit ? <ObjectivesEditor id={t.id} objectives={t.learning_objectives ?? []} /> : <ul>{(t.learning_objectives ?? []).map((o) => <li key={o}>{o}</li>)}</ul>}
                        </details>
                      ))}
                      {canEdit && <div style={{ marginTop: 8 }}><NodeEditor level="topic" parentId={s.id} addLabel="Add topic" /></div>}
                    </details>
                  ))}
                </details>
              ))}
              {canEdit && <div style={{ marginLeft: 16, marginTop: 8 }}><NodeEditor level="module" parentId={b.id} addLabel="Add module" /></div>}
            </details>
          ))}
          {canEdit && <div style={{ marginTop: 12 }}><NodeEditor level="block" parentId={y.id} addLabel="Add block" /></div>}
        </section>
      ))}
    </div>
  );
}
