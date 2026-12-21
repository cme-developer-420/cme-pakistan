import { createClient } from "@/lib/supabase/server";

export default async function Contact() {
  const sb = await createClient();
  const { data } = await sb.from("site_settings").select("value").eq("key", "contact_number").maybeSingle();
  const number = (data?.value || process.env.NEXT_PUBLIC_CME_CONTACT_NUMBER || "").trim();
  const tel = number.replace(/[^\d+]/g, "");
  return (
    <>
      <h1>Talk to a real person</h1>
      <section className="card" style={{ marginTop: 16 }}>
        {number ? (<><p>Call or message the CME team on:</p>
          <p style={{ fontSize: 28, fontWeight: 800, whiteSpace: "pre-wrap" }}>{tel.length >= 7 ? <a href={`tel:${tel}`}>{number}</a> : number}</p></>)
          : <p className="muted">The CME contact number is coming soon.</p>}
      </section>
    </>
  );
}
