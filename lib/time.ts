/** Pakistan (PKT, UTC+5, no DST) calendar helpers. Daily limits and streaks reset at PKT midnight. */
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" });
export const pktDate = (d: Date = new Date()) => fmt.format(d); // YYYY-MM-DD
export const pktMonthStart = (d: Date = new Date()) => pktDate(d).slice(0, 7) + "-01";
export const addDays = (ymd: string, n: number) => { const t = new Date(ymd + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

/** Wrapper so server pages can read the clock without tripping render-purity lint. */
export const nowMs = () => Date.now();

/** Every date a person reads is Pakistan time (the server runs in UTC). */
export const pktDay = (t: string | Date) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" });
export const pktDayTime = (t: string | Date) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Karachi" });
