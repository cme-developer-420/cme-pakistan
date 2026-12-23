"use client";

import { ActionForm, SubmitButton } from "@/components/Form";
import { forgetDevices, saveSettings, setRole } from "./actions";

export type Member = { id: string; name: string; email: string; role: string; devices: number; me: boolean };
type S = Record<string, string | undefined>;

const Code = () => <label className="code-field">Authenticator code<input name="code" className="code-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>;

export function ContactForm({ s }: { s: S }) {
  return (
    <ActionForm action={saveSettings} className="card form" aria-label="Contact and payment details">
      <h2>Contact and payment details</h2>
      <p className="muted">Shown to students on the payment page and under Help &amp; Support as soon as you save. A field left empty is not shown.</p>
      <label>WhatsApp number<input name="contact_number" inputMode="tel" defaultValue={s.contact_number} placeholder="+92 300 1234567" /><small className="muted">Students get a “Text on WhatsApp” button that opens a chat with this number.</small></label>
      <div className="field-row">
        <label>Hours you answer<input name="contact_hours" defaultValue={s.contact_hours} placeholder="Monday to Saturday, 10 am to 8 pm" /></label>
        <label>How soon students hear back<input name="contact_reply" defaultValue={s.contact_reply} placeholder="Within one working day" /></label>
      </div>
      <label>Bank account details<textarea name="bank_details" defaultValue={s.bank_details} /><small className="muted">One detail on each line, for example the title, the account number and the IBAN. Students get a Copy button on every line.</small></label>
      <label>Easypaisa details<textarea name="easypaisa_details" defaultValue={s.easypaisa_details} /></label>
      <div className="code-row"><Code /><SubmitButton className="btn-primary" busy="Saving…" complete>Save</SubmitButton></div>
    </ActionForm>);
}

export function FlashcardForm({ s }: { s: S }) {
  return (
    <ActionForm action={saveSettings} className="card form" aria-label="Flashcards">
      <h2>Flashcards</h2>
      <p className="muted">How many cards a student may start for the first time each day. Cards that come back for review are not limited. While this is empty, no card can be published.</p>
      <label>New flashcards a day<input name="flashcard_new_per_day" type="number" min={1} max={999} defaultValue={s.flashcard_new_per_day} /></label>
      <div className="code-row"><Code /><SubmitButton className="btn-primary" busy="Saving…" complete>Save</SubmitButton></div>
    </ActionForm>);
}

/** The team: who, which role, and which devices may skip the code. */
export function TeamForms({ team, roles }: { team: Member[]; roles: [string, string, string][] }) {
  const options = (out: string) => <>{roles.map(([k, l]) => <option key={k} value={k}>{l}</option>)}{out && <option value="student">{out}</option>}</>;
  return (
    <>
      <ul className="team">{team.map((t) => (
        <li key={t.id} data-member={t.email}>
          <span className="avatar" aria-hidden="true">{t.name.trim().charAt(0).toUpperCase() || "?"}</span>
          <div className="team-who"><b>{t.name}{t.me && <small> (you)</small>}</b><small>{t.email}</small></div>
          <span className={`role-pill ${t.role}`}>{roles.find(([k]) => k === t.role)?.[1]}</span>
          <div className="team-code"><small>{t.devices ? `${t.devices} ${t.devices === 1 ? "device skips" : "devices skip"} the code` : "Asked for the code at every login"}</small>
            {t.devices > 0 && <form action={forgetDevices}><input type="hidden" name="id" value={t.id} /><SubmitButton className="link-btn" busy="Forgetting…">Ask again</SubmitButton></form>}</div>
          {!t.me && <details className="team-change"><summary className="btn-ghost">Change role</summary>
            <ActionForm action={setRole} className="form" aria-label={`Role of ${t.name}`}><input type="hidden" name="id" value={t.id} />
              <div className="code-row"><label>New role<select name="role" defaultValue={t.role}>{options("Take out of the team")}</select></label><Code /><SubmitButton className="btn-primary" busy="Saving…" complete>Save role</SubmitButton></div></ActionForm></details>}
        </li>))}</ul>
      <ActionForm action={setRole} className="form team-add" aria-label="Add someone to the team" clear>
        <h3>Add someone to the team</h3><p className="muted">They create an ordinary account on the website first. At their first login after this they set up the authenticator app.</p>
        <div className="code-row"><label>Their email<input name="email" type="email" required autoComplete="off" /></label><label>Role<select name="role" defaultValue="author">{options("")}</select></label><Code /><SubmitButton className="btn-primary" busy="Adding…" complete>Add</SubmitButton></div>
      </ActionForm>
      <dl className="role-guide">{roles.map(([k, l, d]) => <div key={k}><dt><span className={`role-pill ${k}`}>{l}</span></dt><dd>{d}</dd></div>)}</dl>
    </>);
}
