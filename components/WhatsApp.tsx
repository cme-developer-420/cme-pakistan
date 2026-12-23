import { whatsAppUrl } from "@/lib/auth/validate";
import { Icon } from "./Icon";

/** The one way to reach the team by phone: always WhatsApp, never a call. Nothing at all while there is no number. */
export function WhatsAppButton({ number, className = "btn wa" }: { number: string | null | undefined; className?: string }) {
  const to = whatsAppUrl(number);
  return to && <a className={className} href={to} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" size={20} />Text on WhatsApp</a>;
}
