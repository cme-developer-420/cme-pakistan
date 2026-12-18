import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth/session";

const blocks = ["Block A", "Block B", "Block C"];
const subjects = ["Anatomy", "Physiology", "Biochemistry", "Histology", "Embryology", "Minors"];

/** Step 1 placeholder shell: structure and theme only, no content or student data. */
export default async function DashboardPlaceholder() {
  const viewer = await requireViewer();
  return (
    <>
      <h1 style={{ fontSize: 34, margin: "4px 0" }}>Assalam-o-Alaikum, {viewer.name.split(" ")[0]}</h1>
      <p className="muted">Your study progress will appear here.</p>

      <div className="grid-dash">
        <section className="hero" aria-label="Continue studying">
          <span className="pill">Continue studying</span>
          <h2 style={{ fontSize: 28, margin: "14px 0 8px" }}>Nothing to continue yet</h2>
          <p style={{ margin: "0 0 20px", color: "var(--on-navy)" }}>
            Pick a topic from the curriculum to begin.
          </p>
          <span className="btn">View curriculum</span>
        </section>
        <div style={{ display: "grid", gap: 24 }}>
          <section className="card" aria-label="Study streak">
            <div className="row" style={{ margin: 0 }}>
              <h2 style={{ fontSize: 20 }}>Study streak</h2>
              <Icon name="flame" />
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>0-day streak</p>
          </section>
          <section className="card" aria-label="Syllabus tracker">
            <h2 style={{ fontSize: 20 }}>Syllabus tracker</h2>
            {blocks.map((b) => (
              <div key={b}>
                <div className="row"><span>{b}</span><b>0%</b></div>
                <div className="bar"><i style={{ width: "0%" }} /></div>
              </div>
            ))}
          </section>
        </div>
      </div>

      <h2 style={{ fontSize: 22, margin: "32px 0 0" }}>Browse by subject</h2>
      <div className="grid-subjects">
        {subjects.map((s) => (
          <div key={s} className="card">
            <h3 style={{ fontSize: 18 }}>{s}</h3>
            <p className="muted" style={{ margin: "4px 0 12px" }}>Content coming soon</p>
            <div className="bar"><i style={{ width: "0%" }} /></div>
          </div>
        ))}
      </div>
    </>
  );
}
