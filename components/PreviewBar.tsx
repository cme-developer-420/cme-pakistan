"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";

/** Stands over every student screen while a superadmin previews. The server refuses every save; stopping the forms here only
 *  spares them an error page. */
export function PreviewBar({ plan }: { plan: string }) {
  const [tried, setTried] = useState(false);
  useEffect(() => {
    const stop = (e: Event) => { if ((e.target as HTMLFormElement).getAttribute("role") === "search") return; e.preventDefault(); e.stopPropagation(); setTried(true); };
    window.addEventListener("submit", stop, true);
    return () => window.removeEventListener("submit", stop, true);
  }, []);
  return (
    <div className="preview-bar" role="status">
      <Icon name="alert" size={18} />
      <p><b>{`Preview: ${plan[0].toUpperCase()}${plan.slice(1)} student.`}</b>{tried ? " Not done: preview is read only." : <span className="wide"> Read only: nothing is saved, started or paid.</span>}</p>
      {/* a full load, so no student screen is kept in memory */}
      <a className="btn" href="/preview/exit">Exit preview</a>
    </div>);
}
