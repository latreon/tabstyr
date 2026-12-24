import { describe, expect, test } from 'vitest';
import { findSleepable, findStale, rematchTabMeta, shouldNotify } from '@/lib/tracker/stale';
import type { TabMeta } from '@/lib/types';

const DAY = 86_400_000;
const NOW = 1_000_000_000_000;

function meta(partial: Partial<TabMeta>): TabMeta {
  return { tabId: 1, key: `k${partial.tabId ?? 1}`, url: 'https://a.com', title: 'A', lastActiveAt: NOW, createdAt: NOW - 10 * DAY, ...partial };
}

describe('findStale', () => {
  test('returns tabs inactive beyond threshold', () => {
    const metas = [
      meta({ tabId: 1, lastActiveAt: NOW - 4 * DAY }),
      meta({ tabId: 2, lastActiveAt: NOW - DAY }),
    ];
    expect(findStale(metas, NOW, 3).map((m) => m.tabId)).toEqual([1]);
  });

  test('excludes snoozed tabs until snooze expires', () => {
    const snoozed = meta({ tabId: 1, lastActiveAt: NOW - 5 * DAY, snoozedUntil: NOW + DAY });
    const expired = meta({ tabId: 2, lastActiveAt: NOW - 5 * DAY, snoozedUntil: NOW - 1 });
    expect(findStale([snoozed, expired], NOW, 3).map((m) => m.tabId)).toEqual([2]);
  });

  test('tab inactive for exactly the threshold is not flagged', () => {
    const exact = meta({ tabId: 1, lastActiveAt: NOW - 3 * DAY });
    expect(findStale([exact], NOW, 3)).toEqual([]);
  });
});

describe('rematchTabMeta', () => {
  test('reassigns tabIds by url match and drops unmatched', () => {
    const metas = [meta({ tabId: 10, url: 'https://a.com' }), meta({ tabId: 11, url: 'https://gone.com' })];
    const out = rematchTabMeta(metas, [{ id: 5, url: 'https://a.com' }]);
    expect(out).toHaveLength(1);
    expect(out[0]!.tabId).toBe(5);
    expect(out[0]!.url).toBe('https://a.com');
  });

  test('duplicate urls match at most once', () => {
    const metas = [meta({ tabId: 10, url: 'https://a.com' })];
    const out = rematchTabMeta(metas, [
      { id: 5, url: 'https://a.com' },
      { id: 6, url: 'https://a.com' },
    ]);
    expect(out).toHaveLength(1);
  });

  test('duplicate metas for the same url keep the most recently active', () => {
    const older = meta({ tabId: 10, url: 'https://a.com', lastActiveAt: NOW - 5 * DAY });
    const newer = meta({ tabId: 11, url: 'https://a.com', lastActiveAt: NOW - DAY });
    // Test both orderings to prove the result is not order-dependent
    const outForward = rematchTabMeta([older, newer], [{ id: 5, url: 'https://a.com' }]);
    expect(outForward).toHaveLength(1);
    expect(outForward[0]!.lastActiveAt).toBe(NOW - DAY);
    const outReverse = rematchTabMeta([newer, older], [{ id: 5, url: 'https://a.com' }]);
    expect(outReverse).toHaveLength(1);
    expect(outReverse[0]!.lastActiveAt).toBe(NOW - DAY);
  });

  test('falls back to a same-page meta when the exact url drifted on restore', () => {
    // Session restore dropped the fragment — exact url no longer matches, but the
    // tab is clearly the same site, so its stable key must survive.
    const m = meta({ tabId: 10, key: 'kKeep', url: 'https://a.com/watch#t=5' });
    const out = rematchTabMeta([m], [{ id: 5, url: 'https://a.com/watch' }]);
    expect(out).toHaveLength(1);
    expect(out[0]!.tabId).toBe(5);
    expect(out[0]!.key).toBe('kKeep');
  });

  test('an exact match wins whatever the tab order is, and no meta is claimed twice', () => {
    const exact = meta({ tabId: 10, key: 'kExact', url: 'https://a.com/docs/x' });
    const out = rematchTabMeta(
      [exact],
      [
        { id: 6, url: 'https://a.com/docs' }, // comes first, but only fits loosely
        { id: 5, url: 'https://a.com/docs/x' },
      ],
    );
    expect(out.map((m) => [m.tabId, m.key])).toEqual([[5, 'kExact']]);
  });

  test.each([
    ['https://a.com/docs', 'https://a.com/docs/', true],
    ['https://a.com/docs', 'https://a.com/docs/intro', true],
    ['https://a.com/app#/inbox', 'https://a.com/app', true],
    ['https://a.com/x', 'https://a.com/z', false],
    ['https://a.com/doc', 'https://a.com/docs', false],
    ['https://a.com/', 'https://a.com/docs', false],
    ['https://a.com/#/inbox', 'https://a.com/#/settings', false],
    ['https://a.com/docs', 'https://b.com/docs', false],
  ])('a drifted url only matches on the same path: %s -> %s is %s', (saved, live, isMatch) => {
    const out = rematchTabMeta([meta({ tabId: 10, key: 'kKeep', url: saved })], [{ id: 5, url: live }]);
    expect(out.map((m) => m.key)).toEqual(isMatch ? ['kKeep'] : []);
  });

  test('N live tabs sharing a url each claim their own meta (no collapse)', () => {
    const older = meta({ tabId: 10, key: 'kOld', url: 'https://a.com', lastActiveAt: NOW - 5 * DAY });
    const newer = meta({ tabId: 11, key: 'kNew', url: 'https://a.com', lastActiveAt: NOW - DAY });
    const out = rematchTabMeta(
      [older, newer],
      [
        { id: 5, url: 'https://a.com' },
        { id: 6, url: 'https://a.com' },
      ],
    );
    expect(out).toHaveLength(2);
    expect(out.map((m) => m.tabId).sort()).toEqual([5, 6]);
    // distinct metas preserved (keys not collapsed onto one)
    expect(new Set(out.map((m) => m.key))).toEqual(new Set(['kOld', 'kNew']));
    // most-recent meta assigned to the first live tab
    expect(out[0]!.key).toBe('kNew');
  });
});

describe('shouldNotify', () => {
  test('notifies when new stale ids exist and not yet notified today', () => {
    expect(shouldNotify([1, 2], [1], '2026-06-10', '2026-06-11')).toBe(true);
  });
  test('does not notify twice on the same day', () => {
    expect(shouldNotify([1, 2], [], '2026-06-11', '2026-06-11')).toBe(false);
  });
  test('does not notify when all stale ids were already notified', () => {
    expect(shouldNotify([1, 2], [1, 2], '2026-06-10', '2026-06-11')).toBe(false);
  });
  test('does not notify when nothing is stale', () => {
    expect(shouldNotify([], [], '2026-06-10', '2026-06-11')).toBe(false);
  });

  test('suppresses even genuinely new stale ids on the same day (max one per day)', () => {
    expect(shouldNotify([99], [1, 2], '2026-06-11', '2026-06-11')).toBe(false);
  });
});

describe('findSleepable', () => {
  const now = 10 * 3_600_000;
  const idle = now - 2 * 3_600_000;
  const base = { id: 1, url: 'https://example.com/', active: false, pinned: false, lastAccessed: idle };
  const ids = (tabs: Parameters<typeof findSleepable>[0]) => findSleepable(tabs, now, 60).map((tab) => tab.id);

  test('picks a tab idle longer than the threshold', () => {
    expect(ids([base])).toEqual([1]);
  });

  test('keeps a tab viewed within the threshold', () => {
    expect(ids([{ ...base, lastAccessed: now - 59 * 60_000 }])).toEqual([]);
  });

  test.each([
    ['active', { active: true }],
    ['pinned', { pinned: true }],
    ['audible', { audible: true }],
    ['already discarded', { discarded: true }],
    ['not auto-discardable', { autoDiscardable: false }],
    ['internal page', { url: 'chrome://extensions' }],
    ['no url', { url: undefined }],
    ['no lastAccessed', { lastAccessed: undefined }],
    ['no id', { id: undefined }],
  ])('skips a %s tab', (_name, override) => {
    expect(ids([{ ...base, ...override }])).toEqual([]);
  });

  test('picks only the eligible tabs from a mix', () => {
    expect(ids([base, { ...base, id: 2, pinned: true }, { ...base, id: 3, url: 'http://a.test/' }])).toEqual([1, 3]);
  });
});
