import { beforeEach, describe, expect, test } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  getAllowedUntilSeconds,
  grantGrace,
  isOverLimit,
  matchSiteLimit,
  pausePageUrl,
  pauseTarget,
  sanitizeSiteLimits,
  siteSecondsToday,
} from '@/lib/site-limits';

beforeEach(() => fakeBrowser.reset());

describe('sanitizeSiteLimits', () => {
  test('normalizes domains, clamps minutes and drops invalid entries', () => {
    expect(
      sanitizeSiteLimits({
        'https://www.YouTube.com/watch': 30,
        'reddit.com': 9999,
        'tiny.com': 1,
        'zero.com': 0,
        'text.com': '30',
        'not a domain': 30,
        'nan.com': Number.NaN,
      }),
    ).toEqual({ 'youtube.com': 30, 'reddit.com': 480, 'tiny.com': 5 });
  });

  test('returns an empty object for non-objects', () => {
    expect(sanitizeSiteLimits(null)).toEqual({});
    expect(sanitizeSiteLimits('x')).toEqual({});
  });

  test('caps the number of entries', () => {
    const many = Object.fromEntries(Array.from({ length: 150 }, (_, index) => [`site${index}.com`, 10]));
    expect(Object.keys(sanitizeSiteLimits(many))).toHaveLength(100);
  });
});

describe('matchSiteLimit', () => {
  const limits = { 'youtube.com': 30, 'music.youtube.com': 60 };

  test('matches subdomains on a label boundary only', () => {
    expect(matchSiteLimit('www.youtube.com', limits)).toBe('youtube.com');
    expect(matchSiteLimit('m.youtube.com', limits)).toBe('youtube.com');
    expect(matchSiteLimit('notyoutube.com', limits)).toBeNull();
    expect(matchSiteLimit('youtube.com.evil.com', limits)).toBeNull();
  });

  test('prefers the most specific entry', () => {
    expect(matchSiteLimit('music.youtube.com', limits)).toBe('music.youtube.com');
  });
});

describe('siteSecondsToday and isOverLimit', () => {
  test('sums active seconds across subdomains of the limited site', () => {
    const stats = [
      { date: 'd', domain: 'youtube.com', seconds: 600, audioSeconds: 100 },
      { date: 'd', domain: 'm.youtube.com', seconds: 300, audioSeconds: 0 },
      { date: 'd', domain: 'other.com', seconds: 900, audioSeconds: 0 },
    ];
    expect(siteSecondsToday(stats, 'youtube.com')).toBe(800);
  });

  test('is over at the limit and respects a grace threshold', () => {
    expect(isOverLimit(1799, 30)).toBe(false);
    expect(isOverLimit(1800, 30)).toBe(true);
    expect(isOverLimit(1800, 30, 2100)).toBe(false);
    expect(isOverLimit(2100, 30, 2100)).toBe(true);
  });
});

describe('pauseTarget', () => {
  const limits = { 'youtube.com': 30 };

  test('accepts an http(s) address of a limited site', () => {
    expect(pauseTarget('https://www.youtube.com/watch?v=1', limits)).toEqual({
      url: 'https://www.youtube.com/watch?v=1',
      limitDomain: 'youtube.com',
    });
  });

  test.each([null, '', 'not a url', 'javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'https://evil.com/', 'https://youtube.com.evil.com/'])(
    'rejects %s',
    (to) => expect(pauseTarget(to, limits)).toBeNull(),
  );

  test('builds an extension page address that round-trips the original', () => {
    const original = 'https://www.youtube.com/watch?v=1&t=2';
    const to = new URL(pausePageUrl(original)).searchParams.get('to');
    expect(to).toBe(original);
  });
});

describe('grace', () => {
  test('buys 5 minutes beyond the current usage and resets on a new day', async () => {
    expect(await getAllowedUntilSeconds('youtube.com', '2026-07-15')).toBe(0);
    await grantGrace('youtube.com', 2000, '2026-07-15');
    expect(await getAllowedUntilSeconds('youtube.com', '2026-07-15')).toBe(2300);
    expect(await getAllowedUntilSeconds('reddit.com', '2026-07-15')).toBe(0);
    expect(await getAllowedUntilSeconds('youtube.com', '2026-07-16')).toBe(0);
  });

  test('a second grace extends from the new usage and keeps other sites', async () => {
    await grantGrace('reddit.com', 100, '2026-07-15');
    await grantGrace('youtube.com', 2000, '2026-07-15');
    await grantGrace('youtube.com', 2300, '2026-07-15');
    expect(await getAllowedUntilSeconds('youtube.com', '2026-07-15')).toBe(2600);
    expect(await getAllowedUntilSeconds('reddit.com', '2026-07-15')).toBe(400);
  });

  test('a new day replaces yesterday state', async () => {
    await grantGrace('reddit.com', 100, '2026-07-15');
    await grantGrace('youtube.com', 2000, '2026-07-16');
    expect(await getAllowedUntilSeconds('reddit.com', '2026-07-16')).toBe(0);
  });
});
