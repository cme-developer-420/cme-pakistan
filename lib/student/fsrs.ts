/**
 * FSRS-5, the open-source scheduler behind Anki, with its published default weights.
 * Formulas and weights: github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm (read 22 Dec 2026).
 * Pure functions: the server stores what they return.
 */
export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy
export type Memory = { stability: number; difficulty: number };
export type Step = Memory & { /** Whole days until the card returns; 0 = again in this sitting. */ days: number };

const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5, FACTOR = 19 / 81;
/** The scheduler's own default: a card returns when there is a 90% chance it is still remembered. */
const RETENTION = 0.9, MAX_DAYS = 36500;
/** "Again" shows the card once more after ten minutes, Anki's default relearning step. */
export const AGAIN_MINUTES = 10;

const clampD = (d: number) => Math.min(10, Math.max(1, d));
const startD = (g: Rating) => W[4] - Math.exp(W[5] * (g - 1)) + 1;
export const recall = (days: number, s: number) => (1 + (FACTOR * days) / s) ** DECAY;
const interval = (s: number) => Math.min(MAX_DAYS, Math.max(1, Math.round((s / FACTOR) * (RETENTION ** (1 / DECAY) - 1))));

function next(m: Memory | null, days: number, g: Rating): Memory {
  if (!m) return { stability: W[g - 1], difficulty: clampD(startD(g)) };
  const { stability: s, difficulty: d } = m;
  const damped = d - W[6] * (g - 3) * ((10 - d) / 9), difficulty = clampD(W[7] * startD(4) + (1 - W[7]) * damped);
  if (days < 1) return { stability: Math.max(0.01, s * Math.exp(W[17] * (g - 3 + W[18]))), difficulty };
  const r = recall(days, s);
  const stability = g === 1
    ? Math.min(s, W[11] * d ** -W[12] * ((s + 1) ** W[13] - 1) * Math.exp(W[14] * (1 - r)))
    : s * (Math.exp(W[8]) * (11 - d) * s ** -W[9] * (Math.exp(W[10] * (1 - r)) - 1) * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1) + 1);
  return { stability: Math.max(0.01, stability), difficulty };
}

/** What each of the four answers would do now. Hard ≤ Good < Easy always holds. */
export function outcomes(m: Memory | null, days: number): Record<Rating, Step> {
  const again = next(m, days, 1), hard = next(m, days, 2), good = next(m, days, 3), easy = next(m, days, 4);
  const g0 = interval(good.stability), h = Math.min(interval(hard.stability), g0), g = Math.max(g0, h), e = Math.max(interval(easy.stability), g + 1);
  return { 1: { ...again, days: 0 }, 2: { ...hard, days: h }, 3: { ...good, days: g }, 4: { ...easy, days: e } };
}
