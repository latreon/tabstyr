import { browser } from 'wxt/browser';
import { domainOf, isWebDomain } from './domain';
import { isExcludedDomain, normalizeEntry } from './excluded-domains';
import { activeSeconds } from './metrics';
import type { DailyStat } from './types';

export const MIN_SITE_LIMIT_MINUTES = 5;
export const MAX_SITE_LIMIT_MINUTES = 480;
export const PAUSE_SECONDS = 10;
const GRACE_SECONDS = 5 * 60;
const MAX_SITE_LIMITS = 100;
const GRACE_KEY = 'siteLimitGrace';

type GraceState = { date: string; allowedUntil: Record<string, number> };

export function sanitizeSiteLimits(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    const domain = normalizeEntry(key);
    if (!isWebDomain(domain) || typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    out[domain] = Math.min(MAX_SITE_LIMIT_MINUTES, Math.max(MIN_SITE_LIMIT_MINUTES, Math.round(value)));
    if (Object.keys(out).length >= MAX_SITE_LIMITS) break;
  }
  return out;
}

/** The most specific limited domain covering `domain`, or null. */
export function matchSiteLimit(domain: string, limits: Record<string, number>): string | null {
  const matches = Object.keys(limits).filter((entry) => isExcludedDomain(domain, [entry]));
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}

export function siteSecondsToday(stats: DailyStat[], limitDomain: string): number {
  return stats
    .filter((stat) => isExcludedDomain(stat.domain, [limitDomain]))
    .reduce((sum, stat) => sum + activeSeconds(stat), 0);
}

export function isOverLimit(seconds: number, limitMinutes: number, allowedUntilSeconds = 0): boolean {
  return seconds >= Math.max(limitMinutes * 60, allowedUntilSeconds);
}

/** The original address if it is http(s) and its site has a limit, else null. */
export function pauseTarget(to: string | null, limits: Record<string, number>): { url: string; limitDomain: string } | null {
  if (!to) return null;
  try {
    const { protocol } = new URL(to);
    if (protocol !== 'http:' && protocol !== 'https:') return null;
  } catch {
    return null;
  }
  const limitDomain = matchSiteLimit(domainOf(to), limits);
  return limitDomain ? { url: to, limitDomain } : null;
}

export function pausePageUrl(original: string): string {
  return `${browser.runtime.getURL('/pause.html')}?to=${encodeURIComponent(original)}`;
}

// Grace is stored as the site seconds up to which the user may keep going today, so a
// grace taken while already far over the limit still buys a full 5 minutes.
export async function getAllowedUntilSeconds(limitDomain: string, today: string): Promise<number> {
  const { [GRACE_KEY]: stored } = await browser.storage.local.get(GRACE_KEY);
  const state = stored as GraceState | undefined;
  return state?.date === today ? (state.allowedUntil[limitDomain] ?? 0) : 0;
}

export async function grantGrace(limitDomain: string, secondsToday: number, today: string): Promise<void> {
  const { [GRACE_KEY]: stored } = await browser.storage.local.get(GRACE_KEY);
  const state = stored as GraceState | undefined;
  const allowedUntil = state?.date === today ? state.allowedUntil : {};
  await browser.storage.local.set({
    [GRACE_KEY]: { date: today, allowedUntil: { ...allowedUntil, [limitDomain]: secondsToday + GRACE_SECONDS } },
  });
}
