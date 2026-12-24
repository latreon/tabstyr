import type { TabMeta } from '../types';
import { domainOf, pagePath } from '../domain';
import { isExcludedDomain } from '../excluded-domains';

const DAY_MS = 86_400_000;

export function findStale(metas: TabMeta[], now: number, thresholdDays: number, excludedDomains: string[] = []): TabMeta[] {
  return metas.filter(
    (m) =>
      now - m.lastActiveAt > thresholdDays * DAY_MS &&
      (!m.snoozedUntil || m.snoozedUntil <= now) &&
      !isExcludedDomain(domainOf(m.url), excludedDomains),
  );
}

const MINUTE_MS = 60_000;

interface SleepCandidate {
  id?: number;
  url?: string;
  active: boolean;
  pinned: boolean;
  audible?: boolean;
  discarded?: boolean;
  autoDiscardable?: boolean;
  lastAccessed?: number;
}

export function findSleepable<T extends SleepCandidate>(tabs: T[], now: number, idleMinutes: number): T[] {
  return tabs.filter(
    (tab) =>
      tab.id !== undefined &&
      !tab.active &&
      !tab.pinned &&
      !tab.audible &&
      !tab.discarded &&
      tab.autoDiscardable !== false &&
      /^https?:/.test(tab.url ?? '') &&
      tab.lastAccessed !== undefined &&
      now - tab.lastAccessed > idleMinutes * MINUTE_MS,
  );
}

// Session restore can alter a URL slightly (trailing slash, dropped hash route,
// redirect to a sub-page). The site root is a prefix of everything, so it never counts.
function isDriftedUrl(a: string, b: string): boolean {
  if (domainOf(a) !== domainOf(b)) return false;
  const [short, long] = [pagePath(a), pagePath(b)].sort((x, y) => x.length - y.length) as [string, string];
  return short === long || (short !== '/' && long.startsWith(short) && '/#'.includes(long[short.length]!));
}

export function rematchTabMeta(metas: TabMeta[], liveTabs: Array<{ id: number; url: string }>): TabMeta[] {
  // Most recently active first, and each meta is claimed once, so N live tabs
  // sharing a URL each get their own instead of collapsing onto one.
  const unclaimed = [...metas].sort((a, b) => b.lastActiveAt - a.lastActiveAt);
  const matched = new Map<number, TabMeta>();
  // All exact matches go first: a loose one must not take another tab's meta.
  // A tab that fits nothing gets a new meta the next time it is used.
  for (const isMatch of [(a: string, b: string) => a === b, isDriftedUrl]) {
    for (const tab of liveTabs) {
      if (matched.has(tab.id)) continue;
      const index = unclaimed.findIndex((m) => isMatch(m.url, tab.url));
      if (index >= 0) matched.set(tab.id, { ...unclaimed.splice(index, 1)[0]!, tabId: tab.id });
    }
  }
  return [...matched.values()];
}

export function shouldNotify(
  staleIds: number[],
  prevNotifiedIds: number[],
  lastNotifiedDate: string,
  today: string,
): boolean {
  if (lastNotifiedDate === today) return false;
  const prev = new Set(prevNotifiedIds);
  return staleIds.some((id) => !prev.has(id));
}
