import { Bricolage_Grotesque } from "next/font/google";
import { Icon } from "@/components/Icon";
import { Wordmark } from "@/components/Wordmark";

const display = Bricolage_Grotesque({ subsets: ["latin"], display: "swap", variable: "--font-display" });

const TOPIC_HOLDS = [
  { icon: "file", name: "Lecture notes", what: "The topic's own lecture PDF" },
  { icon: "book", name: "Textbook notes", what: "Only the textbook pages for this topic" },
  { icon: "layers", name: "Revision notes", what: "A quick recap before the exam" },
  { icon: "list", name: "MCQs", what: "Every option explained, right and wrong" },
] as const;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`auth ${display.variable}`}>
      <section className="auth-intro" aria-labelledby="auth-headline">
        <Wordmark width={148} priority />
        <p className="auth-eyebrow">Clinicals Made Easy · 1st year MBBS</p>
        <h2 id="auth-headline" className="auth-headline">Every topic, in the order KMU teaches it.</h2>
        <p className="auth-lede">Open a topic and everything for it is in one place — notes, the right textbook pages and the MCQs that test it.</p>

        <div className="topic-sheet">
          <p className="sheet-trail">
            1st Year <Icon name="chev" size={12} /> Block A <Icon name="chev" size={12} /> Foundation <Icon name="chev" size={12} /> Physiology <Icon name="chev" size={12} /> <b>Topic</b>
          </p>
          <ul>
            {TOPIC_HOLDS.map((t) => (
              <li key={t.name}>
                <span className="sheet-icon"><Icon name={t.icon} size={18} /></span>
                <span><b>{t.name}</b><small>{t.what}</small></span>
              </li>
            ))}
          </ul>
          <p className="sheet-done"><Icon name="check" size={16} /> A topic is done when its notes and MCQs are both done.</p>
        </div>

        <ul className="auth-extras">
          <li><Icon name="timer" size={18} /> Timed mock exams, marked the moment you submit</li>
          <li><Icon name="bot" size={18} /> AI tutor that answers only from CME notes and shows the source <span>Monthly &amp; Yearly</span></li>
        </ul>
      </section>

      <main className="auth-panel">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
