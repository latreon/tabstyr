import { describe, expect, test } from 'vitest';
import { buildReceipt, latestActiveDate, MAX_RECEIPT_SITES } from '@/lib/receipt';
import type { DailyStat } from '@ext/types';

const stat = (date: string, domain: string, seconds: number, audioSeconds = 0): DailyStat => ({ date, domain, seconds, audioSeconds });

const stats = [
  stat('2026-07-12', 'github.com', 3600),
  stat('2026-07-12', 'www.youtube.com', 1800),
  stat('2026-07-10', 'github.com', 600),
  stat('2026-07-01', 'github.com', 9999),
  stat('2026-07-13', 'news.ycombinator.com', 0),
];

describe('latestActiveDate', () => {
  test('skips days with no active time', () => expect(latestActiveDate(stats)).toBe('2026-07-12'));
  test('is null for an empty backup', () => expect(latestActiveDate([])).toBeNull());
});

describe('buildReceipt', () => {
  test('builds a day with category subtotals and a total', () => {
    const receipt = buildReceipt(stats, { range: 'day', endDate: '2026-07-12', hideSites: false })!;
    expect(receipt.totalSeconds).toBe(5400);
    expect(receipt.dayCount).toBe(1);
    expect(receipt.groups.map((group) => group.category)).toEqual(['Dev', 'Media']);
    expect(receipt.groups[0]!.lines).toEqual([{ domain: 'github.com', rank: 1, seconds: 3600 }]);
    expect(receipt.groups[1]!.lines[0]!.domain).toBe('youtube.com');
  });

  test('a week covers seven days ending on the chosen day', () => {
    const receipt = buildReceipt(stats, { range: 'week', endDate: '2026-07-12', hideSites: false })!;
    expect(receipt.startDate).toBe('2026-07-06');
    expect(receipt.totalSeconds).toBe(6000);
    expect(receipt.dayCount).toBe(2);
  });

  test('subtracts audio time like the dashboard does', () => {
    const receipt = buildReceipt([stat('2026-07-12', 'github.com', 1000, 400)], { range: 'day', endDate: '2026-07-12', hideSites: false })!;
    expect(receipt.totalSeconds).toBe(600);
  });

  test('hiding site names leaves no domain on any line', () => {
    const receipt = buildReceipt(stats, { range: 'week', endDate: '2026-07-12', hideSites: true })!;
    expect(JSON.stringify(receipt)).not.toContain('github');
    expect(receipt.groups.flatMap((group) => group.lines.map((line) => line.rank))).toEqual([1, 2]);
  });

  test('returns null when the range has no data', () => {
    expect(buildReceipt(stats, { range: 'day', endDate: '2026-07-05', hideSites: false })).toBeNull();
  });

  test('caps the lines and keeps totals whole', () => {
    const many = Array.from({ length: MAX_RECEIPT_SITES + 5 }, (_, index) => stat('2026-07-12', `site${index}.example`, 100 + index));
    const receipt = buildReceipt(many, { range: 'day', endDate: '2026-07-12', hideSites: false })!;
    expect(receipt.groups.reduce((sum, group) => sum + group.lines.length, 0)).toBe(MAX_RECEIPT_SITES);
    expect(receipt.hiddenSiteCount).toBe(5);
    const shown = receipt.groups.reduce((sum, group) => sum + group.seconds, 0);
    expect(shown + receipt.hiddenSiteSeconds).toBe(receipt.totalSeconds);
    expect(receipt.siteCount).toBe(MAX_RECEIPT_SITES + 5);
  });

  test('applies the backup category overrides', () => {
    const receipt = buildReceipt(stats, { range: 'day', endDate: '2026-07-12', hideSites: false, overrides: { 'github.com': 'Work' } })!;
    expect(receipt.groups[0]!.category).toBe('Work');
  });
});
