import { describe, expect, test } from 'vitest';
import {
  categorize,
  groupByCategory,
  isCategory,
  CATEGORIES,
  CATEGORY_PRODUCTIVITY,
  allCategoryIds,
  categoryColor,
  categoryLabel,
  categoryProductivityOf,
  splitByPageRules,
  type CustomCategory,
} from '@/lib/categories';

describe('categorize', () => {
  test('maps known domains to their default category', () => {
    expect(categorize('github.com')).toBe('Dev');
    expect(categorize('gitlab.example.com')).toBe('Dev');
    expect(categorize('www.youtube.com')).toBe('Media');
    expect(categorize('twitter.com')).toBe('Social');
    expect(categorize('mail.google.com')).toBe('Work');
    expect(categorize('cnn.com')).toBe('News');
    expect(categorize('amazon.de')).toBe('Shopping');
  });

  test('falls back to Other for unknown domains', () => {
    expect(categorize('some-random-site.example')).toBe('Other');
  });

  test('maps local-dev hosts (localhost / bare IPv4) to Dev', () => {
    expect(categorize('localhost')).toBe('Dev');
    expect(categorize('127.0.0.1')).toBe('Dev');
    expect(categorize('192.168.1.10')).toBe('Dev');
    // explicit override still wins over the local-dev default
    expect(categorize('127.0.0.1', { '127.0.0.1': 'Work' })).toBe('Work');
  });

  test('user override beats the default rules', () => {
    expect(categorize('youtube.com', { 'youtube.com': 'Work' })).toBe('Work');
  });

  test('is case-insensitive', () => {
    expect(categorize('GitHub.com')).toBe('Dev');
  });

  test('covers non-US sites in the built-in rules', () => {
    expect(categorize('yandex.ru')).toBe('Other'); // portal — intentionally not categorized
    expect(categorize('mail.yandex.ru')).toBe('Work');
    expect(categorize('www.bilibili.com')).toBe('Media');
    expect(categorize('weibo.com')).toBe('Social');
    expect(categorize('cafe.naver.com')).toBe('Social');
    expect(categorize('nikkei.com')).toBe('News');
    expect(categorize('taobao.com')).toBe('Shopping');
    expect(categorize('gitee.com')).toBe('Dev');
  });

  test('recognizes banks, payments, and investing as Finance', () => {
    expect(categorize('www.paypal.com')).toBe('Finance');
    expect(categorize('hsbc.co.uk')).toBe('Finance');
    expect(categorize('icicibank.com')).toBe('Finance');
    expect(categorize('sparkasse.de')).toBe('Finance');
    expect(categorize('coinbase.com')).toBe('Finance');
    expect(categorize('robinhood.com')).toBe('Finance');
    expect(categorize('chase.com')).toBe('Finance');
  });

  test('does not misclassify lookalike domains', () => {
    // The Finance token is 'chase.com', not bare 'chase', so 'purchase'-style
    // hosts are not swallowed.
    expect(categorize('mypurchases.example')).toBe('Other');
  });

  test('matches built-in tokens on label boundaries, not raw substring', () => {
    // Real boundary matches still work…
    expect(categorize('mobile.x.com')).toBe('Social');
    expect(categorize('shop.amazon.com')).toBe('Shopping');
    // …but lookalikes that merely contain a token are not swallowed.
    expect(categorize('notx.com')).toBe('Other'); // contains 'x.com'
    expect(categorize('myamazon-clone.com')).toBe('Other'); // contains 'amazon'
    expect(categorize('mygithub.io')).toBe('Other'); // contains 'github'
  });

  test('user rules (substring) beat built-in rules but lose to exact overrides', () => {
    const rules = [{ pattern: 'mybank', category: 'Work' as const }];
    expect(categorize('mybank.example', {}, rules)).toBe('Work');
    // exact override still wins over a matching user rule
    expect(categorize('mybank.example', { 'mybank.example': 'Other' }, rules)).toBe('Other');
  });

  test('user rules are applied in order, first match wins', () => {
    const rules = [
      { pattern: 'shop', category: 'Shopping' as const },
      { pattern: 'shopx', category: 'Work' as const },
    ];
    expect(categorize('shopx.io', {}, rules)).toBe('Shopping');
  });

  test('groupByCategory honours user rules', () => {
    const out = groupByCategory(
      [{ domain: 'naver.com', seconds: 40, audioSeconds: 0 }],
      {},
      [{ pattern: 'naver', category: 'News' }],
    );
    expect(out).toEqual([{ category: 'News', seconds: 40, audioSeconds: 0 }]);
  });
});

describe('isCategory', () => {
  test('accepts valid categories and rejects others', () => {
    for (const c of CATEGORIES) expect(isCategory(c)).toBe(true);
    expect(isCategory('Nonsense')).toBe(false);
    expect(isCategory(42)).toBe(false);
    expect(isCategory(undefined)).toBe(false);
  });
});

describe('groupByCategory', () => {
  test('aggregates domains into categories, sorted by time', () => {
    const out = groupByCategory([
      { domain: 'github.com', seconds: 100, audioSeconds: 0 },
      { domain: 'gitlab.com', seconds: 50, audioSeconds: 0 },
      { domain: 'youtube.com', seconds: 200, audioSeconds: 30 },
    ]);
    expect(out[0]).toEqual({ category: 'Media', seconds: 200, audioSeconds: 30 });
    expect(out[1]).toEqual({ category: 'Dev', seconds: 150, audioSeconds: 0 });
  });

  test('respects overrides during grouping', () => {
    const out = groupByCategory([{ domain: 'youtube.com', seconds: 60, audioSeconds: 0 }], {
      'youtube.com': 'Work',
    });
    expect(out).toEqual([{ category: 'Work', seconds: 60, audioSeconds: 0 }]);
  });
});

describe('custom category resolvers', () => {
  const CUSTOM: CustomCategory[] = [{ name: 'Learning', color: '#123abc', productivity: 'productive' }];

  test('an override can assign a domain to a custom category', () => {
    expect(categorize('coursera.org', { 'coursera.org': 'Learning' })).toBe('Learning');
  });

  test('a rule can route a domain to a custom category', () => {
    expect(categorize('go.udemy.com', {}, [{ pattern: 'udemy', category: 'Learning' }])).toBe('Learning');
  });

  test('categoryColor resolves built-ins from the map and customs from their def', () => {
    expect(categoryColor('Dev')).toBe('#10b981');
    expect(categoryColor('Learning', CUSTOM)).toBe('#123abc');
    expect(categoryColor('Unknown', CUSTOM)).toBe('#94a3b8'); // fallback
  });

  test('categoryLabel localizes built-ins but shows a custom name verbatim', () => {
    const t = (key: string) => `T:${key}`;
    expect(categoryLabel('Dev', t)).toBe('T:categories.Dev');
    expect(categoryLabel('Learning', t)).toBe('Learning');
  });

  test('categoryProductivityOf reads the mapping for built-ins and the def for customs', () => {
    expect(categoryProductivityOf('Social', CATEGORY_PRODUCTIVITY)).toBe('distracting');
    expect(categoryProductivityOf('Learning', CATEGORY_PRODUCTIVITY, CUSTOM)).toBe('productive');
    expect(categoryProductivityOf('Ghost', CATEGORY_PRODUCTIVITY, CUSTOM)).toBe('neutral'); // fallback
  });

  test('allCategoryIds appends custom names after the built-ins', () => {
    expect(allCategoryIds(CUSTOM)).toEqual([...CATEGORIES, 'Learning']);
  });
});

// Regression cover: needles that also appear in a LATER, broader list must be
// claimed by the earlier list, and the modern-web categories must not all be "Other"
// (everything in Other counts as neutral, i.e. excluded from the Focus % denominator).
describe('categorize — overlapping and modern tokens', () => {
  test('AWS hosts are Dev, not swallowed by Shopping\'s "amazon"', () => {
    for (const d of ['aws.amazon.com', 'console.aws.amazon.com', 's3.console.aws.amazon.com', 'docs.aws.amazon.com']) {
      expect(categorize(d)).toBe('Dev');
    }
  });

  test('other cloud consoles are Dev', () => {
    expect(categorize('console.cloud.google.com')).toBe('Dev');
    expect(categorize('portal.azure.com')).toBe('Dev');
  });

  test('Amazon media subdomains are Media, and the shop is still Shopping', () => {
    expect(categorize('music.amazon.com')).toBe('Media');
    expect(categorize('amazon.com')).toBe('Shopping');
    expect(categorize('amazon.co.uk')).toBe('Shopping');
  });

  test('AI assistants get their own AI category', () => {
    for (const d of ['chatgpt.com', 'chat.openai.com', 'claude.ai', 'gemini.google.com', 'copilot.microsoft.com']) {
      expect(categorize(d)).toBe('AI');
    }
  });

  test('vendor docs and technical learning are Dev', () => {
    for (const d of ['developer.apple.com', 'learn.microsoft.com', 'docs.python.org', 'react.dev', 'coursera.org', 'udemy.com']) {
      expect(categorize(d)).toBe('Dev');
    }
  });

  test('search engines stay neutral (Other) — navigation is not work or distraction', () => {
    for (const d of ['google.com', 'bing.com', 'duckduckgo.com']) {
      expect(categorize(d)).toBe('Other');
    }
  });

  test('a user override still beats every built-in token', () => {
    expect(categorize('chatgpt.com', { 'chatgpt.com': 'Social' })).toBe('Social');
  });
});

describe('page rules', () => {
  const start = new Date(2026, 5, 11, 10, 0).getTime();
  const date = '2026-06-11';
  const visit = (url: string, seconds: number, audio = false) => ({
    url,
    domain: 'a.com',
    start,
    end: start + seconds * 1000,
    audio,
  });
  const stats = [{ date, domain: 'a.com', seconds: 600, audioSeconds: 30 }];

  test('a page rule beats a site rule for that page, the site rule still covers the rest', () => {
    const rules = [
      { pattern: 'a.com', category: 'Work' },
      { pattern: 'a.com/feed', category: 'Social' },
    ];
    expect(categorize('a.com/feed', {}, rules)).toBe('Social');
    expect(categorize('a.com', {}, rules)).toBe('Work');
  });

  test('moves time on matching pages into their own domain/path row', () => {
    const rows = splitByPageRules(
      stats,
      [visit('https://a.com/Feed', 100), visit('https://a.com/Feed', 50), visit('https://a.com/other', 200)],
      [{ pattern: 'a.com/feed', category: 'Social' }],
    );
    expect(rows).toEqual([
      { date, domain: 'a.com', seconds: 450, audioSeconds: 30 },
      { date, domain: 'a.com/feed', seconds: 150, audioSeconds: 0 },
    ]);
    expect(stats[0]!.seconds).toBe(600);
  });

  test('leaves background audio on matching pages in the site row', () => {
    const rows = splitByPageRules(
      stats,
      [visit('https://a.com/feed', 100, true), visit('https://a.com/other', 100)],
      [{ pattern: 'a.com/feed', category: 'Social' }],
    );
    expect(rows).toBe(stats);
  });

  test('keeps a "|" in the page path', () => {
    const rows = splitByPageRules(stats, [visit('https://a.com/feed#/a|b', 50)], [{ pattern: 'a.com/feed', category: 'Social' }]);
    expect(rows.map((row) => row.domain)).toEqual(['a.com', 'a.com/feed#/a|b']);
  });

  test('returns the stats untouched without page rules or matching sessions', () => {
    const site = [{ pattern: 'a.com', category: 'Work' }];
    expect(splitByPageRules(stats, [visit('https://a.com/feed', 100)], site)).toBe(stats);
    const page = [{ pattern: 'a.com/feed', category: 'Social' }];
    expect(splitByPageRules(stats, [visit('https://a.com/other', 100)], page)).toBe(stats);
  });

  test('never moves more than the stored day total and skips days without a row', () => {
    const page = [{ pattern: 'a.com/feed', category: 'Social' }];
    const rows = splitByPageRules(stats, [visit('https://a.com/feed', 5000)], page);
    expect(rows.find((row) => row.domain === 'a.com')!.seconds).toBe(0);
    expect(rows.find((row) => row.domain === 'a.com/feed')!.seconds).toBe(600);
    expect(splitByPageRules([], [visit('https://a.com/feed', 100)], page)).toEqual([]);
    const empty = [{ date, domain: 'a.com', seconds: 0, audioSeconds: 0 }];
    expect(splitByPageRules(empty, [visit('https://a.com/feed', 100)], page)).toEqual(empty);
  });
});
