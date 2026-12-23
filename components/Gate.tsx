"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

/** Shown when a student without the needed plan presses the last button of a working preview. The server has already refused; this says why and where to go. */
export function Gate({ open, onClose, title, children, go = "See plans" }: { open: boolean; onClose: () => void; title: string; children: ReactNode; go?: string }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) box.current?.showModal(); else box.current?.close(); }, [open]);
  return (
    <dialog ref={box} className="gate" aria-labelledby="gate-title" onClose={onClose}>
      <span className="mini big round"><Icon name="lock" size={26} /></span>
      <h2 id="gate-title">{title}</h2><p>{children}</p>
      <div><Link className="btn" href="/plans">{go}<Icon name="arrow" size={17} /></Link><button type="button" className="btn-ghost" onClick={() => box.current?.close()}>Not now</button></div>
    </dialog>);
}
