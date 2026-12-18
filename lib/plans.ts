/** Locked plan limits (CLAUDE.md). Enforced server-side; the browser never decides. */
export type Plan = "free" | "monthly" | "yearly";

export const PLAN_CONFIG = {
  free: { label: "Free", pricePkr: 0, aiDaily: 0, aiMonthly: 0 },
  monthly: { label: "Monthly", pricePkr: 500, aiDaily: 10, aiMonthly: 200 },
  yearly: { label: "Yearly", pricePkr: 1500, aiDaily: 30, aiMonthly: 600 },
} as const satisfies Record<Plan, { label: string; pricePkr: number; aiDaily: number; aiMonthly: number }>;

export const FREE_PREVIEW = { mcqs: 10, notes: 2 } as const;
