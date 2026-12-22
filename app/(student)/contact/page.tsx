import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Crumbs } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

const TOPICS = [
  ["A payment", "Have the transaction ID and the date ready. Its status is always on your Plans page.", "/plans", "Open Plans"],
  ["Your account or a device", "Tell the team your account email. You can edit your details yourself in Settings.", "/settings", "Open Settings"],
  ["A mistake in a question", "Quote its ID, such as CME-1042. The Report button under every question reaches the team directly.", "/qbank", "Open MCQ Bank"],
] as const;

export default async function Contact() {
  const { data } = await (await createClient()).from("site_settings").select("key,value").in("key", ["contact_number", "contact_hours", "contact_reply"]);
  const d = Object.fromEntries((data ?? []).map((s) => [s.key, s.value.trim()])) as Record<string, string | undefined>;
  const number = d.contact_number || (process.env.NEXT_PUBLIC_CME_CONTACT_NUMBER ?? "").trim();
  const tel = number.replace(/[^\d+]/g, "");
  return (
    <>
      <Crumbs items={[["Help & Support"]]} />
      <div className="page-title-row"><span className="mini big"><Icon name="phone" size={28} /></span><div><h1>Talk to a real person</h1><p>The CME team answers questions about payments, accounts and mistakes in the content.</p></div></div>
      <div className="reach">
        <section className="panel" aria-label="CME team">
          {number ? (<>
            <small>Call or message the CME team</small>
            <p className="contact-no">{tel.length >= 7 ? <a href={`tel:${tel}`}>{number}</a> : number}</p>
            {tel.length >= 7 && <div className="actions"><a className="btn" href={`tel:${tel}`}>Call now</a></div>}
          </>) : (<>
            <small>The CME team</small>
            <p className="contact-no" style={{ fontSize: 28, marginBottom: 8 }}>The number appears here once the team publishes it</p>
          </>)}
          {(d.contact_hours || d.contact_reply) && <dl>
            {d.contact_hours && <div><dt>Hours</dt><dd>{d.contact_hours}</dd></div>}
            {d.contact_reply && <div><dt>You hear back</dt><dd>{d.contact_reply}</dd></div>}
          </dl>}
        </section>
        <section className="card" aria-label="What to have ready">
          <h2>What to have ready</h2><ul className="lines">
          {TOPICS.map(([t, x, href, go]) => <li key={t}><span className="grow"><b>{t}</b><small>{x}</small></span><Link className="btn-ghost" href={href}>{go}</Link></li>)}</ul>
        </section>
      </div>
    </>
  );
}
