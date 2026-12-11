import { addDays } from '@ext/time';
import { displayDomain } from '@ext/domain';
import { activeSeconds } from '@ext/metrics';
import { makeCategorizer, type CategoryId } from '@ext/categories';
import type { DailyStat } from '@ext/types';

export type ReceiptRange = 'day' | 'week';

export const MAX_RECEIPT_SITES = 12;
const WEEK_DAYS = 7;

export interface ReceiptLine {
  /** Site name, absent when the visitor hides site names. */
  domain?: string;
  /** 1-based rank by time, used to label hidden sites. */
  rank: number;
  seconds: number;
}

export interface ReceiptGroup {
  category: CategoryId;
  seconds: number;
  lines: ReceiptLine[];
}

export interface Receipt {
  startDate: string;
  endDate: string;
  groups: ReceiptGroup[];
  siteCount: number;
  hiddenSiteCount: number;
  hiddenSiteSeconds: number;
  totalSeconds: number;
  dayCount: number;
}

export interface ReceiptOptions {
  range: ReceiptRange;
  endDate: string;
  hideSites: boolean;
  overrides?: Record<string, CategoryId>;
}

/** Most recent day that has any active time, or null for an empty backup. */
export function latestActiveDate(dailyStats: DailyStat[]): string | null {
  let latest: string | null = null;
  for (const stat of dailyStats) {
    if (activeSeconds(stat) > 0 && (!latest || stat.date > latest)) latest = stat.date;
  }
  return latest;
}

/** Null when the chosen days hold no active time. */
export function buildReceipt(dailyStats: DailyStat[], options: ReceiptOptions): Receipt | null {
  const startDate = options.range === 'week' ? addDays(options.endDate, 1 - WEEK_DAYS) : options.endDate;
  const categorize = makeCategorizer(options.overrides);
  const secondsByDomain = new Map<string, number>();
  const activeDates = new Set<string>();
  for (const stat of dailyStats) {
    const seconds = activeSeconds(stat);
    if (seconds <= 0 || stat.date < startDate || stat.date > options.endDate) continue;
    secondsByDomain.set(stat.domain, (secondsByDomain.get(stat.domain) ?? 0) + seconds);
    activeDates.add(stat.date);
  }
  if (!secondsByDomain.size) return null;

  const ranked = [...secondsByDomain].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const groupByCategory = new Map<CategoryId, ReceiptGroup>();
  let hiddenSiteCount = 0;
  let hiddenSiteSeconds = 0;
  let totalSeconds = 0;
  ranked.forEach(([domain, seconds], index) => {
    totalSeconds += seconds;
    if (index >= MAX_RECEIPT_SITES) {
      hiddenSiteCount++;
      hiddenSiteSeconds += seconds;
      return;
    }
    const category = categorize(domain);
    let group = groupByCategory.get(category);
    if (!group) {
      group = { category, seconds: 0, lines: [] };
      groupByCategory.set(category, group);
    }
    group.seconds += seconds;
    group.lines.push({ domain: options.hideSites ? undefined : displayDomain(domain), rank: index + 1, seconds });
  });

  return {
    startDate,
    endDate: options.endDate,
    groups: [...groupByCategory.values()].sort((a, b) => b.seconds - a.seconds),
    siteCount: ranked.length,
    hiddenSiteCount,
    hiddenSiteSeconds,
    totalSeconds,
    dayCount: activeDates.size,
  };
}
