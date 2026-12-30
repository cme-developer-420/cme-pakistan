"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "@/components/Link";
import { forget, progressOf, useUploads, type Upload } from "@/components/send-file";
import { fileArrived } from "./content/files";

/** PDFs whose form is already saved, on every admin page: how far they are, and the word to the server once one has arrived. */
export function Sending() {
  const all = useUploads().filter((u) => u.note), router = useRouter(), told = useRef(new Set<Upload>()), sending = all.some((u) => u.state === "sending");
  useEffect(() => {
    for (const u of all) if (u.state === "sent" && !told.current.has(u)) {
      told.current.add(u);
      void (async () => { // a fast line is done before its form is saved
        for (let i = 0; i < 40; i++) { if (u.note && (await fileArrived(u.note.id, u.ref, u.note.submit).catch(() => "wait")) === "ok") break; await new Promise((r) => setTimeout(r, 1500)); }
        forget(u); router.refresh();
      })();
    }
  }, [all, router]);
  useEffect(() => {
    if (!sending) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stay); return () => window.removeEventListener("beforeunload", stay);
  }, [sending]);
  return all.map((u) => (
    <div key={u.ref.id} className={`notice${u.state === "failed" ? "" : " info"} sending`} role="status">
      <p><Link href={`/admin/content/notes/${u.note!.id}`}><b>{u.note!.title}</b></Link>{u.state === "sending" ? `: sending the PDF, ${progressOf(u)}. You can work on other pages; keep this tab open.` : u.state === "sent" ? ": the PDF has arrived." : ": the PDF did not arrive in full. Check your connection."}</p>
      {u.state === "failed" ? <button type="button" className="btn-ghost" onClick={() => void u.again()}>Send the rest</button> : <div className="bar"><i style={{ width: `${(u.sent / u.file.size) * 100}%` }} /></div>}
    </div>));
}

/** A note page whose PDF is being read shows the result by itself. */
export function StillPreparing({ note }: { note: string }) {
  const router = useRouter(), here = useUploads().some((u) => u.note?.id === note); // still on its way from this tab: nothing new to see yet
  useEffect(() => { if (here) return; const t = setInterval(() => router.refresh(), 3000); return () => clearInterval(t); }, [here, router]);
  return null;
}
