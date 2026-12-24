"use client";

import Form from "next/form";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "./Icon";

export type FormMsg = { ok?: string; error?: string };
const State = createContext<{ pending: boolean; pressed: string | null; missing: string[] | null }>({ pending: false, pressed: null, missing: null });

/** What a field is called on the screen. Used to name what is still missing. */
const nameOf = (el: Element) => (el.getAttribute("data-name") ?? el.closest("fieldset[data-name]")?.getAttribute("data-name") ?? el.closest("label")?.firstChild?.textContent ?? el.getAttribute("aria-label") ?? "").replace(/\s*\(.*?\)\s*$/, "").trim();
const missingIn = (form: HTMLFormElement) => [...new Set([...form.elements].flatMap((el) => ("validity" in el && !(el as HTMLInputElement).validity.valid ? [(el as HTMLInputElement).validity.customError ? (el as HTMLInputElement).validationMessage : nameOf(el)] : [])))].filter(Boolean);

const PART = 2 * 1024 * 1024; // small enough that a slow line sees it move
/** A file the host would refuse for its size goes up in parts first; the form then only names them. Sent once per file. */
async function sendParts(fd: FormData, to: string, sent: Map<string, string>, progress: (pct: number) => void) {
  for (const [name, f] of [...fd]) if (f instanceof File && f.size > PART) {
    const is = `${f.name}:${f.size}:${f.lastModified}`; let ref = sent.get(is);
    if (!ref) {
      const id = crypto.randomUUID(), n = Math.ceil(f.size / PART);
      for (let i = 0; i < n; i++) { progress(Math.round((i / n) * 100)); const go = () => fetch(`${to}?id=${id}&n=${i}`, { method: "POST", body: f.slice(i * PART, (i + 1) * PART) }).then((r) => r.ok, () => false); if (!(await go()) && !(await go())) throw new Error("part"); }
      sent.set(is, (ref = JSON.stringify({ id, n, name: f.name, type: f.type })));
    }
    fd.delete(name); fd.set(`${name}_parts`, ref);
  }
}

/**
 * A form that answers. The pressed button turns at once and cannot be pressed twice, what was typed stays when the server
 * says no, and the answer appears next to the button. A SubmitButton with `complete` waits until every field is right.
 * `check` runs on every change for rules one field cannot know alone (it may call setCustomValidity).
 * `bigFiles` is the address that takes the parts of a big file.
 */
export function ActionForm<S extends FormMsg>({ action, children, check, foot = true, clear, bigFiles, ...rest }: { action: (s: S, fd: FormData) => Promise<S>; children: ReactNode | ((s: S) => ReactNode); check?: (form: HTMLFormElement) => void; foot?: boolean; clear?: boolean; bigFiles?: string } & Omit<ComponentProps<"form">, "action" | "children">) {
  const [msg, send, sending] = useActionState(action, {} as Awaited<S>), sent = useRef(new Map<string, string>()), [up, setUp] = useState<number | "failed" | null>(null), pending = sending || typeof up === "number", [pressed, setPressed] = useState<string | null>(null), [missing, setMissing] = useState<string[] | null>(null), box = useRef<HTMLFormElement>(null);
  const look = () => { const f = box.current; if (!f) return; check?.(f); const now = missingIn(f); setMissing((was) => (was && was.join() === now.join() ? was : now)); };
  // After the server has answered: a form for adding things empties itself, and the fields are looked at again.
  useEffect(() => { if (clear && msg.ok) box.current?.reset(); look(); }, [msg]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form {...rest} ref={box} action={send} onInput={look} onChange={look} onSubmit={(e) => {
      e.preventDefault(); if (pending) return;
      const by = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null, fd = new FormData(e.currentTarget, by);
      setPressed(by?.value || null);
      if (!bigFiles) return startTransition(() => send(fd));
      setUp(-1); sendParts(fd, bigFiles, sent.current, setUp).then(() => { startTransition(() => send(fd)); setUp(null); }, () => setUp("failed"));
    }}>
      <State value={{ pending, pressed, missing }}>
        {typeof children === "function" ? children(msg as S) : children}
        {typeof up === "number" && up >= 0 && <p className="needs" role="status">{`Uploading the file: ${up}%`}</p>}
        {foot && <FormAnswer msg={up === "failed" ? { error: "The file did not arrive. Check your connection and press the button again." } : msg} />}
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

type Btn = { busy?: string | null; complete?: boolean; confirm?: string; waiting?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>;

/** Submit button for any form with a server action: turns and locks at once. Both texts share one place, so nothing moves.
 *  `waiting` is for a button that starts its work itself, outside a form. */
export function SubmitButton({ children, busy = "Working…", complete, waiting = false, confirm: ask, disabled, className = "", onClick, ...rest }: Btn) {
  const own = useContext(State), form = useFormStatus(), pending = own.pending || form.pending || waiting;
  const pressed = own.pending ? own.pressed : rest.name && form.data?.get(rest.name), mine = pending && (!rest.value || !pressed || pressed === rest.value);
  const wait = !!complete && !!own.missing?.length;
  return (
    <button {...rest} className={`${className} submit-btn`} disabled={disabled || pending || wait} aria-busy={mine || undefined} data-busy={mine || undefined}
      onClick={(e) => { if (ask && !window.confirm(ask)) return e.preventDefault(); onClick?.(e); }}>
      <span className="face">{children}</span><span className="face busy" aria-hidden={!mine}><i className="spin" />{busy}</span>
    </button>);
}

/** Search and filter forms (GET): the button answers at once while the next page is on its way. */
export const GetForm = Form;
