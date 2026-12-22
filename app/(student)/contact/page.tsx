import { Empty } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";

export default async function Contact() {
  const sb = await createClient();
  const { data } = await sb.from("site_settings").select("value").eq("key", "contact_number").maybeSingle();
  const number = (data?.value || process.env.NEXT_PUBLIC_CME_CONTACT_NUMBER || "").trim();
  const tel = number.replace(/[^\d+]/g, "");
  return (
    <>
      <h1>Talk to a real person</h1>
      <div style={{ marginTop: 20 }}>
        {number ? (
          <section className="card" style={{ maxWidth: 640 }}>
            <p className="muted" style={{ margin: 0 }}>Call or message the CME team about your account, a payment or a mistake in the material.</p>
            <p className="contact-no">{tel.length >= 7 ? <a href={`tel:${tel}`}>{number}</a> : number}</p>
          </section>)
          : <Empty icon="phone" title="The CME number is coming soon">You will be able to call or message the team here about your account, a payment or a mistake in the material.</Empty>}
      </div>
    </>
  );
}
