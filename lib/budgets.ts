import { CATEGORIES, isCategory, type CategoryId, type CategorySlice } from './categories';

// Per-category daily time budgets — pure helpers shared by the dashboard (progress
// + "over" markers) and the background nudge. Analytics only: nothing here blocks a
// site, it just measures today's active time against a user-set minute limit.

const SECONDS_PER_MINUTE = 60;

/**
 * Active seconds in a category slice, clamped ≥0. Input is already active-only —
 * the single audio-subtraction point is `activeSeconds` (applied upstream in
 * useStats.activeStats and by the background nudge before grouping). This does NOT
 * subtract audio again; doing so double-counted audio for pre-subtracted callers.
 */
export function activeCategorySeconds(slice: { seconds: number; audioSeconds?: number }): number {
  return Math.max(0, slice.seconds);
}

/** Fraction of a category's daily budget used (0–1+, clamped ≥0). 0 when unset. */
export function budgetProgress(
  slice: { seconds: number; audioSeconds: number } | undefined,
  budgetMinutes: number | undefined,
): number {
  if (!budgetMinutes || budgetMinutes <= 0) return 0;
  const active = slice ? activeCategorySeconds(slice) : 0;
  return Math.max(0, active / (budgetMinutes * SECONDS_PER_MINUTE));
}

/**
 * Categories whose today active time has reached or passed their budget. Built-ins
 * come first in the canonical CATEGORIES order, then any custom-category budgets in
 * their stored key order, so the result is stable across calls.
 */
export function exceededBudgets(
  slices: CategorySlice[],
  budgets: Partial<Record<CategoryId, number>>,
): CategoryId[] {
  const byCat = new Map<CategoryId, CategorySlice>(slices.map((s) => [s.category, s]));
  const keys: CategoryId[] = [...CATEGORIES, ...Object.keys(budgets).filter((k) => !isCategory(k))];
  const out: CategoryId[] = [];
  for (const c of keys) {
    const budget = budgets[c];
    if (!budget || budget <= 0) continue;
    const active = activeCategorySeconds(byCat.get(c) ?? { seconds: 0, audioSeconds: 0 });
    if (active >= budget * SECONDS_PER_MINUTE) out.push(c);
  }
  return out;
}

/** Domains whose active time today has reached their site budget, in budget key order. */
export function exceededSiteBudgets(
  domains: Array<{ domain: string; seconds: number }>,
  budgets: Record<string, number>,
): string[] {
  const secondsByDomain = new Map(domains.map((d) => [d.domain, d.seconds]));
  return Object.entries(budgets)
    .filter(([domain, minutes]) => minutes > 0 && (secondsByDomain.get(domain) ?? 0) >= minutes * SECONDS_PER_MINUTE)
    .map(([domain]) => domain);
}

/**
 * Whether to fire the once-a-day budget nudge: at least one category is over budget
 * and we haven't already notified today. Budgets reset each calendar day, so — unlike
 * the stale-tab throttle — we deliberately do NOT dedupe against yesterday's
 * categories: crossing a budget again on a new day is a fresh, notify-worthy event.
 */
export function shouldNotifyBudget(exceeded: CategoryId[], lastNotifiedDate: string, today: string): boolean {
  return lastNotifiedDate !== today && exceeded.length > 0;
}
