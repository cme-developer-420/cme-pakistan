import Link from "@/components/Link";
import { Icon } from "@/components/Icon";
import { PageHead } from "@/components/ui";
import { WhatsAppButton } from "@/components/WhatsApp";
import { whatsAppUrl } from "@/lib/auth/validate";
import { createClient } from "@/lib/supabase/server";

const TOPICS = [
  ["card", "A payment", "Have the transaction ID and the date ready. Its status is always on your Plans page.", "/plans", "Open Plans"],
  ["laptop", "Your account or a device", "Tell the team your account email. You can edit your details yourself in Settings.", "/settings", "Open Settings"],
  ["checkfile", "A mistake in a question", "Quote its ID, such as CME-1042. The Report button under every question reaches the team directly.", "/qbank", "Open MCQ Bank"],
] as const;

export default async function Contact() {
  const { data } = await (await createClient()).from("site_settings").select("key,value").in("key", ["contact_number", "contact_hours", "contact_reply"]);
  const d = Object.fromEntries((data ?? []).map((s) => [s.key, s.value.trim()])) as Record<string, string | undefined>;
  const number = d.contact_number || (process.env.NEXT_PUBLIC_CME_CONTACT_NUMBER ?? "").trim();
  const chat = whatsAppUrl(number), [, digits, who] = /^([+\d\s()-]+)([^]*)$/.exec(number) ?? [null, number, ""]; // the team may type a name after the number
  return (
    <>
      <PageHead icon="help" title="Help & Support" text="Payments, your account, or a mistake in the content." />
      <section className="panel person" aria-label="Talk to a real person">
        <span className="mini big round"><Icon name="whatsapp" size={30} /></span>
        <div className="grow"><h2>Talk to a real person</h2>
          {chat ? <p className="contact-no">{digits.trim()}{who.trim() && <small>{who.trim()}</small>}</p> : <p>The WhatsApp number of the CME team appears here once it is published.</p>}</div>
        {(d.contact_hours || d.contact_reply) && <dl>
          {d.contact_hours && <div><dt>Hours</dt><dd>{d.contact_hours}</dd></div>}
          {d.contact_reply && <div><dt>You hear back</dt><dd>{d.contact_reply}</dd></div>}
        </dl>}
        {chat && <WhatsAppButton number={number} />}
      </section>
      <div className="three ready">{TOPICS.map(([icon, t, x, href, go]) => <section key={t} className="card"><span className="mini big"><Icon name={icon} size={26} /></span><h2>{t}</h2><p>{x}</p><Link className="btn-ghost" href={href}>{go}</Link></section>)}</div>
    </>
  );
}
