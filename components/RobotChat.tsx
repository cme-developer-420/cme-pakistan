"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { TutorChat } from "./TutorChat";
import { DoctorRobot } from "./DoctorRobot";
import { Icon } from "./Icon";

/** Paid plans: the floating doctor robot opens the "CME Doctor" chat drawer (V4 35/38-chat-open). */
export function RobotChat() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [open]);
  if (path.startsWith("/tutor")) return null; // the full-page tutor is already open
  const topic = /^\/topic\/([0-9a-f-]{36})/.exec(path)?.[1] ?? null;
  return (
    <>
      {!open && <button type="button" className="robot" aria-label="Ask the CME AI doctor" title="Ask the CME AI doctor" onClick={() => setOpen(true)}><DoctorRobot /></button>}
      {open && (
        <div className="drawer-wrap">
          <div className="drawer-scrim" onClick={() => setOpen(false)} />
          <aside className="drawer" role="dialog" aria-modal="true" aria-label="CME Doctor">
            <header className="drawer-head">
              <span className="drawer-bot"><DoctorRobot size={38} /></span>
              <div><b>CME Doctor</b><span>Answers only from CME material</span></div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => setOpen(false)}><Icon name="x" size={20} /></button>
            </header>
            <TutorChat topicId={topic} />
          </aside>
        </div>
      )}
    </>
  );
}
