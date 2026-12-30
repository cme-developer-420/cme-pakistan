"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** One plain question in a box of the site. Escape and the first button mean no. */
export function Ask({ title, children, no, yes, danger, onNo, onYes }: { title: string; children: ReactNode; no: string; yes: string; danger?: boolean; onNo: () => void; onYes: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!, keep = (e: Event) => e.stopPropagation(); d.showModal();
    d.addEventListener("pointerdown", keep); return () => { d.removeEventListener("pointerdown", keep); d.close(); }; // an open menu behind it stays as it is
  }, []);
  return (
    <dialog ref={box} className="gate ask" aria-labelledby="ask-title" aria-describedby="ask-text" onCancel={(e) => { e.preventDefault(); onNo(); }}>
      <h2 id="ask-title">{title}</h2><p id="ask-text">{children}</p>
      <div><button type="button" className="btn" autoFocus onClick={onNo}>{no}</button><button type="button" className={danger ? "btn-danger" : "btn-ghost"} onClick={onYes}>{yes}</button></div>
    </dialog>);
}
