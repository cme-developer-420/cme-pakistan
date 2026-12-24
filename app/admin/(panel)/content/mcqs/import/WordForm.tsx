"use client";

import { useState } from "react";
import { ActionForm, StillNeeded, SubmitButton } from "@/components/Form";
import { Icon } from "@/components/Icon";
import type { TopicOption } from "@/lib/admin/hierarchy";
import { TopicSelect } from "../../TopicSelect";
import { McqPreview } from "../McqPreview";
import { importWord, type WordState } from "./word";

const many = (n: number) => `${n} ${n === 1 ? "question" : "questions"}`;

/** One Word document for one topic: check it, read what was found, then import the good questions as drafts. */
export function WordForm({ topics, topic }: { topics: TopicOption[]; topic?: string }) {
  const [old, setOld] = useState<WordState | null>(null); // the preview that no longer belongs to the chosen file or topic
  return (
    <ActionForm action={importWord} bigFiles="/admin/content/upload" className="stack" aria-label="Import from Word">
      {(s: WordState) => { const found = s !== old ? s.found : undefined, bad = found?.filter((q) => q.problems.length) ?? [], good = (found?.length ?? 0) - bad.length; return (
        <>
          <section className="card form" onChange={() => setOld(s)}>
            <h2>From a Word document</h2>
            <p className="muted">One document for each topic, written exactly like the template. The questions become drafts. Nothing is published from here.</p>
            <p><a className="link with-icon" href="/admin/content/mcqs/import/template" download><Icon name="file" size={17} />Download the template</a></p>
            <TopicSelect topics={topics} value={topic} />
            <label>Word document (.docx)<input type="file" name="file" data-name="Word document" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required /></label>
            <StillNeeded done="Ready to be checked." />
            <div className="inline-form"><SubmitButton className={found ? "btn-ghost" : "btn-primary"} busy="Reading the document…" name="intent" value="check" complete>Check the document</SubmitButton></div>
          </section>
          {found && (
            <section className="card import-found" aria-label="What was found">
              <h2>{`${many(found.length)} found`}</h2>
              <p>{bad.length ? `${good} ready to import. ${bad.length} with a problem, skipped. Correct ${bad.length === 1 ? "it" : "them"} in Word and import the document again: what is already there is recognised.` : "All of them are ready to import."}</p>
              {bad.length > 0 && <ul className="import-problems" role="alert">{bad.map((q, i) => <li key={i}><Icon name="alert" size={18} /><div><b>{q.name}</b><ul>{q.problems.map((p) => <li key={p}>{p}</li>)}</ul></div></li>)}</ul>}
              {good > 0 && <div className="inline-form"><SubmitButton className="btn-primary" busy="Importing…" name="intent" value="import" complete>{`Import ${many(good)} as ${good === 1 ? "a draft" : "drafts"}`}</SubmitButton></div>}
              <ol className="import-list">{found.map(({ name, problems, ...q }, i) => <li key={i}><p className="q-meta"><span className="q-chip">{name}</span><span className={`status-pill ${problems.length ? "bad" : "published"}`}>{problems.length ? "Skipped" : "Ready"}</span></p>{problems.map((p) => <p key={p} className="error">{p}</p>)}<McqPreview {...q} /></li>)}</ol>
            </section>)}
        </>); }}
    </ActionForm>);
}
