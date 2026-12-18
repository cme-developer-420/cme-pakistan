export const YEARS = ["1st Year", "2nd Year", "3rd Year", "4th Year", "Final Year"] as const;

export type SignupInput = {
  name: string; email: string; whatsapp: string; college: string;
  university: string; year: string; password: string;
};

const clean = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

export function readSignup(fd: FormData): SignupInput {
  return {
    name: clean(fd.get("name")), email: clean(fd.get("email")).toLowerCase(),
    whatsapp: clean(fd.get("whatsapp")), college: clean(fd.get("college")),
    university: clean(fd.get("university")), year: clean(fd.get("year")),
    password: typeof fd.get("password") === "string" ? (fd.get("password") as string) : "",
  };
}

/** Server-side validation (never trust the browser). Returns a plain message or null. */
export function validateSignup(s: SignupInput): string | null {
  if (s.name.length < 2 || s.name.length > 120) return "Please enter your full name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email) || s.email.length > 254) return "Please enter a valid email address.";
  if (!/^\+?[0-9][0-9\s-]{6,18}$/.test(s.whatsapp)) return "Please enter a valid WhatsApp number (digits only, e.g. 03xx xxxxxxx).";
  if (s.college.length < 2 || s.college.length > 160) return "Please enter your college.";
  if (s.university.length < 2 || s.university.length > 160) return "Please enter your university.";
  if (!(YEARS as readonly string[]).includes(s.year)) return "Please choose your year.";
  if (s.password.length < 8 || s.password.length > 72) return "Password must be 8 to 72 characters.";
  return null;
}
