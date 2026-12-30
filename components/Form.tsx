"use client";

import Form from "next/form";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Ask } from "./Ask";
import { Icon } from "./Icon";
import { BIG, MOST_BYTES, forget, noteChanged, progressOf, upload, useUploads, type Upload } from "./send-file";

export type FormMsg = { ok?: string; error?: string };
/** What a button asks before it acts: what will happen, and the name of the action. */
export type Question = { title: string; text: string; yes: string; danger?: boolean };
const State = createContext<{ pending: boolean; pressed: string | null; missing: string[] | null }>({ pending: false, pressed: null, missing: null });

/** What a field is called on the screen. Used to name what is still missing. */
const nameOf = (el: Element) => (el.getAttribute("data-name") ?? el.closest("fieldset[data-name]")?.getAttribute("data-name") ?? el.closest("label")?.firstChild?.textContent ?? el.getAttribute("aria-label") ?? "").replace(/\s*\(.*?\)\s*$/, "").trim();
const missingIn = (form: HTMLFormElement) => [...new Set([...form.elements].flatMap((el) => ("validity" in el && !(el as HTMLInputElement).validity.valid ? [(el as HTMLInputElement).validity.customError ? (el as HTMLInputElement).validationMessage : nameOf(el)] : [])))].filter(Boolean);

/**
 * A form that answers. The pressed button turns at once and cannot be pressed twice, what was typed stays when the server
 * says no, and the answer appears next to the button. A SubmitButton with `complete` waits until every field is right.
 * `check` runs on every change for rules one field cannot know alone (it may call setCustomValidity).
 * `bigFiles` is the address that takes the parts of a big file; it is on its way from the moment it is chosen. With `later` the
 * form does not wait for it: the file goes on while the person works elsewhere, and the note it belongs to is finished then.
 */
export function ActionForm<S extends FormMsg>({ action, children, check, foot = true, clear, bigFiles, later, ...rest }: { action: (s: S, fd: FormData) => Promise<S>; children: ReactNode | ((s: S) => ReactNode); check?: (form: HTMLFormElement) => void; foot?: boolean; clear?: boolean; bigFiles?: string; later?: boolean } & Omit<ComponentProps<"form">, "action" | "children">) {
  const [msg, send, sending] = useActionState(action, {} as Awaited<S>), all = useUploads(), [files, setFiles] = useState<Record<string, Upload>>({}), [waits, setWaits] = useState(false), pending = sending || waits, [pressed, setPressed] = useState<string | null>(null), [missing, setMissing] = useState<string[] | null>(null), box = useRef<HTMLFormElement>(null);
  const look = () => { const f = box.current; if (!f) return; check?.(f); const now = missingIn(f); setMissing((was) => (was && was.join() === now.join() ? was : now)); };
  // After the server has answered: a form for adding things empties itself, and the fields are looked at again.
  useEffect(() => { if (clear && msg.ok) box.current?.reset(); look(); }, [msg]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = Object.values(files).filter((u) => all.includes(u) && !u.note), own = useRef(files); useEffect(() => { own.current = files; }, [files]);
  useEffect(() => () => Object.values(own.current).forEach((u) => { if (!u.note) forget(u); }), []); // the form is gone: nobody will send it
  const pick = (el: EventTarget) => {
    if (!bigFiles || !(el instanceof HTMLInputElement) || el.type !== "file") return;
    const f = el.files?.[0], old = files[el.name]; el.setCustomValidity(f && f.size > MOST_BYTES ? "a file of at most 40 MB" : ""); if (old && !old.note) forget(old);
    setFiles(({ [el.name]: _gone, ...others }) => (f && f.size > BIG && f.size <= MOST_BYTES ? { ...others, [el.name]: upload(f, bigFiles) } : others));
  };
  /** Names the big files instead of carrying them. False: one did not arrive. */
  const name = async (fd: FormData) => {
    for (const [field, f] of [...fd]) if (f instanceof File && f.size > BIG) {
      const u = files[field]; if (!u) return false;
      if (later) noteChanged(u, { id: String(fd.get("id") ?? u.ref.id), title: String(fd.get("title")), submit: fd.get("intent") === "submit" });
      else if (!(await u.done) && !(await u.again())) return false;
      fd.delete(field); fd.set(`${field}_parts`, JSON.stringify(u.ref));
    }
    return true;
  };
  return (
    <form {...rest} ref={box} action={send} onInput={look} onChange={(e) => { pick(e.target); look(); }} onSubmit={(e) => {
      e.preventDefault(); if (pending) return;
      const by = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null, fd = new FormData(e.currentTarget, by);
      setPressed(by?.value || null);
      if (!bigFiles) return startTransition(() => send(fd));
      setWaits(true); void name(fd).then((ok) => { if (ok) startTransition(() => send(fd)); setWaits(false); });
    }}>
      <State value={{ pending, pressed, missing }}>
        {typeof children === "function" ? children(msg as S) : children}
        {mine.map((u) => <p key={u.ref.id} className="needs" role="status">{u.state === "sent" ? `${u.file.name} has arrived.` : u.state === "sending" ? `Sending ${u.file.name}: ${progressOf(u)}${pending ? "" : ". You can fill in the rest meanwhile."}` : ""}</p>)}
        {foot && <FormAnswer msg={!waits && mine.some((u) => u.state === "failed") ? { error: "The file did not arrive. Check your connection and press the button again." } : msg} />}
      </State>
    </form>);
}

/** The server's answer, and before that what still has to be filled in. */
function FormAnswer({ msg }: { msg: FormMsg }) {
  const { pending } = useContext(State);
  return <div className="form-answer" aria-live="polite">{!pending && msg.error ? <p className="answer bad" role="alert"><Icon name="alert" size={18} />{msg.error}</p> : !pending && msg.ok ? <p className="answer good"><Icon name="check" size={18} />{msg.ok}</p> : null}</div>;
}

/** "Still needed: …", shown while a button that wants a complete form is waiting. */
export function StillNeeded({ done = "Everything is filled in." }: { done?: string }) {
  const { missing } = useContext(State);
  if (!missing) return null;
  return <p className={`needs${missing.length ? "" : " ready"}`} role="status">{missing.length ? <><b>Still needed:</b>{` ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ` and ${missing.length - 6} more` : ""}`}</> : <><Icon name="check" size={16} />{done}</>}</p>;
}

type Btn = { busy?: string | null; complete?: boolean; confirm?: Question; waiting?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>;

/** Submit button for any form with a server action: turns and locks at once. Both texts share one place, so nothing moves.
 *  `confirm` asks first, in a box of the site. `waiting` is for a button that starts its work itself, outside a form. */
export function SubmitButton({ children, busy = "Working…", complete, waiting = false, confirm: ask, disabled, className = "", onClick, ...rest }: Btn) {
  const own = useContext(State), form = useFormStatus(), pending = own.pending || form.pending || waiting;
  const pressed = own.pending ? own.pressed : rest.name && form.data?.get(rest.name), mine = pending && (!rest.value || !pressed || pressed === rest.value);
  const wait = !!complete && !!own.missing?.length, self = useRef<HTMLButtonElement>(null), [asking, setAsking] = useState(false);
  return (<>
    <button {...rest} ref={self} className={`${className} submit-btn`} disabled={disabled || pending || wait} aria-busy={mine || undefined} data-busy={mine || undefined}
      onClick={(e) => { if (ask) { e.preventDefault(); return setAsking(true); } onClick?.(e); }}>
      <span className="face">{children}</span><span className="face busy" aria-hidden={!mine}><i className="spin" />{busy}</span>
    </button>
    {ask && asking && <Ask title={ask.title} no="Cancel" yes={ask.yes} danger={ask.danger} onNo={() => setAsking(false)} onYes={() => { setAsking(false); self.current?.form?.requestSubmit(self.current); }}>{ask.text}</Ask>}
  </>);
}

/** Search and filter forms (GET): the button answers at once while the next page is on its way. */
export const GetForm = Form;
