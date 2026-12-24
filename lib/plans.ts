/** Locked plan limits (CLAUDE.md). Enforced server-side; the browser never decides.
 *  newCardsDaily: flashcards started for the first time in a day. Due reviews have no limit. Not named to students as a number. */
export type Plan = "free" | "monthly" | "yearly";

export const PLAN_CONFIG = {
  free: { label: "Free", pricePkr: 0, aiDaily: 0, aiMonthly: 0, newCardsDaily: 0 },
  monthly: { label: "Monthly", pricePkr: 500, aiDaily: 10, aiMonthly: 200, newCardsDaily: 15 },
  yearly: { label: "Yearly", pricePkr: 1500, aiDaily: 30, aiMonthly: 600, newCardsDaily: 30 },
} as const satisfies Record<Plan, { label: string; pricePkr: number; aiDaily: number; aiMonthly: number; newCardsDaily: number }>;

/** Student-facing AI wording: sell the benefit, never show the limit numbers (they stay enforced above). */
export const AI_PITCH = {
  monthly: "AI Tutor for daily study",
  yearly: "AI Tutor with higher limits, best for exam season",
} as const;

/** Promo code as typed → stored form (upper-case), or "" when it cannot be a code. */
export const normalizePromo = (raw: unknown) => {
  const c = String(raw ?? "").trim().toUpperCase();
  return /^[A-Z0-9_-]{3,32}$/.test(c) ? c : "";
};

/** Database result (0019 promo functions) → message the student sees. */
export function promoMessage(result: string, planLabel: string): string {
  const M: Record<string, string> = {
    not_found: "That promo code was not found. Check the spelling and try again.",
    disabled: "This promo code is no longer active.",
    expired: "This promo code has expired.",
    wrong_plan: `This promo code does not apply to the ${planLabel} plan.`,
    used_up: "This promo code has already been used the maximum number of times.",
    already_used: "You have already used this promo code.",
    not_free: "This promo code changed. Please check the new price below.",
    is_free: "This promo code now gives the plan free. Activate it below.",
    duplicate_txn: "This transaction ID has already been submitted. If this is a mistake, please talk to a real person.",
    missing: "Promo codes are not available yet. You can still pay the full price.",
  };
  return M[result] ?? "This promo code could not be applied. Please try again.";
}

/** The database update (migration) that adds a function/table has not been run yet. */
export const isMissingFn = (e: { code?: string } | null) => !!e && ["PGRST202", "PGRST205", "42883", "42P01"].includes(e.code ?? "");

/** Why a payment was not accepted. The team picks one of these and the student reads it as it stands, so nothing private or careless can reach them. */
export const REJECT_REASONS = [
  "The amount has not arrived in our account.",
  "The transaction ID does not match a payment we received.",
  "The amount sent is not the price of this plan.",
  "The screenshot could not be read.",
  "This payment was already used for another plan.",
] as const;

/** What each plan opens, in one list for the public page, Plans and the buy page. No limits are named to students. */
export const PLAN_POINTS: Record<Plan, string[]> = {
  free: ["A preview of the notes and MCQs", "Syllabus tracker and study streak", "Paid features shown, unlocked with a plan"],
  monthly: ["Every published MCQ, with all options explained", "Master Notes and Revision Notes", "Quiz Builder and Mock Exams", "Flashcards and your own notes", AI_PITCH.monthly],
  yearly: ["Everything in Monthly", "Study planner, your topics day by day", AI_PITCH.yearly, "One payment covers the whole year"],
};
