"use client";

import { Icon } from "@/components/Icon";

/** Opens or closes every level of the syllabus tree in the same card. */
export function TreeButtons() {
  const all = (open: boolean) => (e: React.MouseEvent) => e.currentTarget.closest("section")?.querySelectorAll("details").forEach((d) => { d.open = open; });
  return <div className="title-side"><button type="button" className="btn-ghost" onClick={all(true)}>Expand all<Icon name="down" size={15} /></button><button type="button" className="btn-ghost up" onClick={all(false)}>Collapse all<Icon name="down" size={15} /></button></div>;
}
