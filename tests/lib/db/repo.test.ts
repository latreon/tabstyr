import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, test } from 'vitest';
import { resetDBConnection } from '@/lib/db/db';
import * as repo from '@/lib/db/repo';
import type { DailyStat, MonthlyStat, Session, TabMeta } from '@/lib/types';

const T0 = new Date(2026, 5, 11, 10, 0).getTime();
const DAY = 86_400_000;

function session(partial: Partial<Session>): Session {
  return { tabId: 1, tabKey: 'k1', url: 'https://a.com/x', domain: 'a.com', start: T0, end: T0 + 60_000, audio: false, ...partial };
}

function tabMeta(partial: Partial<TabMeta>): TabMeta {
  return { tabId: 1, key: 'mk1', url: 'https://a.com', title: 'A', lastActiveAt: T0, createdAt: T0, ...partial };
}

// --- seeding through the shipped write paths -------------------------------
// The repo exposes exactly the writers the extension uses. Tests seed through
// those rather than through test-only primitives, so what they exercise is what
// ships (an earlier version of this file drove several helpers that no longer had
// any production caller).
const seedSessions = (sessions: Session[]) => repo.commitSessions(sessions, []);
const seedStats = (deltas: DailyStat[]) => repo.commitSessions([], deltas);
/** Seed the monthly archive. restoreAll is its only direct writer (prune is the
 *  other, indirect one) — note it CLEARS every store first, so seed monthly first. */
const seedMonthly = (rows: MonthlyStat[]) => repo.restoreAll([], [], [], rows);

/** Foreground seconds per stable tab key — the attribution `tabKey` exists for. */
async function secondsByKey(key: string): Promise<number> {
  const all = await repo.getAllSessions();
  return all
    .filter((s) => s.tabKey === key && !s.audio)
    .reduce((sum, s) => sum + (s.end - s.start) / 1000, 0);
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory(); // fresh DB per test
  resetDBConnection();
});

describe('sessions + stats', () => {
  test('commitSessions writes sessions and stats in one transaction', async () => {
    await repo.commitSessions(
      [session({}), session({ tabKey: 'k2', tabId: 2 })],
      [{ date: '2026-06-11', domain: 'a.com', seconds: 120, audioSeconds: 0 }],
    );
    expect(await secondsByKey('k1')).toBe(60);
    expect(await secondsByKey('k2')).toBe(60);
    expect(await repo.getStatsRange('2026-06-11', '2026-06-11')).toEqual([
      { date: '2026-06-11', domain: 'a.com', seconds: 120, audioSeconds: 0 },
    ]);
  });

  test('commitSessions accumulates stat deltas into existing rows', async () => {
    await seedStats([{ date: '2026-06-11', domain: 'a.com', seconds: 60, audioSeconds: 0 }]);
    await repo.commitSessions([session({})], [{ date: '2026-06-11', domain: 'a.com', seconds: 30, audioSeconds: 30 }]);
    expect(await repo.getStatsRange('2026-06-11', '2026-06-11')).toEqual([
      { date: '2026-06-11', domain: 'a.com', seconds: 90, audioSeconds: 30 },
    ]);
  });

  test('sessions keep separate totals when a restart reuses a tab id', async () => {
    // Same numeric tabId, different stable keys — the totals must not merge.
    await seedSessions([session({ tabId: 7, tabKey: 'old' }), session({ tabId: 7, tabKey: 'new' })]);
    expect(await secondsByKey('old')).toBe(60);
    expect(await secondsByKey('new')).toBe(60);
  });

  test('background-audio sessions are stored but are not foreground time', async () => {
    await seedSessions([
      session({}), // 60s foreground
      session({ start: T0 + 100_000, end: T0 + 130_000, audio: true }), // 30s audio
    ]);
    expect(await secondsByKey('k1')).toBe(60);
    expect(await repo.getAllSessions()).toHaveLength(2);
  });

  test('applyDailyStatsMax takes the max per row and is idempotent', async () => {
    await seedStats([{ date: '2026-06-11', domain: 'a.com', seconds: 100, audioSeconds: 20 }]);
    // Lower import → existing kept; higher field → raised.
    await repo.applyDailyStatsMax([{ date: '2026-06-11', domain: 'a.com', seconds: 60, audioSeconds: 40 }]);
    await repo.applyDailyStatsMax([{ date: '2026-06-11', domain: 'b.com', seconds: 30, audioSeconds: 0 }]);
    // Re-applying the same import changes nothing.
    await repo.applyDailyStatsMax([{ date: '2026-06-11', domain: 'a.com', seconds: 60, audioSeconds: 40 }]);
    const stats = await repo.getStatsRange('2026-06-11', '2026-06-11');
    expect(stats).toContainEqual({ date: '2026-06-11', domain: 'a.com', seconds: 100, audioSeconds: 40 });
    expect(stats).toContainEqual({ date: '2026-06-11', domain: 'b.com', seconds: 30, audioSeconds: 0 });
  });

  test('getStatsRange filters by date range', async () => {
    await seedStats([
      { date: '2026-06-01', domain: 'a.com', seconds: 10, audioSeconds: 0 },
      { date: '2026-06-11', domain: 'a.com', seconds: 20, audioSeconds: 0 },
    ]);
    const stats = await repo.getStatsRange('2026-06-05', '2026-06-30');
    expect(stats).toHaveLength(1);
    expect(stats[0]!.date).toBe('2026-06-11');
  });

  test('getStatsRange from==to returns all domains for that single day', async () => {
    await seedStats([
      { date: '2026-06-11', domain: 'a.com', seconds: 10, audioSeconds: 0 },
      { date: '2026-06-11', domain: 'z.com', seconds: 20, audioSeconds: 0 },
      { date: '2026-06-12', domain: 'a.com', seconds: 5, audioSeconds: 0 },
    ]);
    const stats = await repo.getStatsRange('2026-06-11', '2026-06-11');
    expect(stats).toHaveLength(2);
  });

  test('getSessionsSince returns sessions overlapping the cutoff', async () => {
    await seedSessions([
      session({ start: T0 - 10 * DAY, end: T0 - 10 * DAY + 60_000 }),
      session({ start: T0 - DAY - 30_000, end: T0 - DAY + 30_000 }),
      session({ start: T0, end: T0 + 60_000 }),
    ]);
    const recent = await repo.getSessionsSince(T0 - DAY);
    expect(recent).toHaveLength(2);
    expect(recent.map((s) => s.start)).toContain(T0 - DAY - 30_000);
  });
});

describe('tabMeta', () => {
  test('upsert, get, getAll, remove round-trip', async () => {
    await repo.upsertTabMeta(tabMeta({}));
    expect((await repo.getTabMeta(1))?.title).toBe('A');
    await repo.upsertTabMeta(tabMeta({ tabId: 2 }));
    expect(await repo.getAllTabMeta()).toHaveLength(2);
    await repo.removeTabMeta(1);
    expect(await repo.getTabMeta(1)).toBeUndefined();
  });

  test('replaceAllTabMeta swaps the whole store', async () => {
    await repo.upsertTabMeta(tabMeta({ tabId: 1 }));
    await repo.replaceAllTabMeta([tabMeta({ tabId: 9 })]);
    const all = await repo.getAllTabMeta();
    expect(all.map((m) => m.tabId)).toEqual([9]);
  });

  test('replaceAllTabMeta with empty array clears the store', async () => {
    await repo.upsertTabMeta(tabMeta({ tabId: 1 }));
    await repo.replaceAllTabMeta([]);
    expect(await repo.getAllTabMeta()).toEqual([]);
  });
});

describe('backfillKeylessSessions', () => {
  function keyless(partial: Partial<Session>): Session {
    const s = session(partial);
    delete (s as { tabKey?: string }).tabKey;
    return s;
  }

  test('stamps only keyless sessions whose tabId matches a current tab', async () => {
    await seedSessions([
      keyless({ tabId: 1 }), // legacy, tab still open
      session({ tabId: 1, tabKey: 'k1' }), // already keyed
      keyless({ tabId: 99 }), // legacy, tab no longer open
    ]);
    const updated = await repo.backfillKeylessSessions(new Map([[1, 'k1']]));
    expect(updated).toBe(1);
    // both tabId-1 sessions now sum under k1; the gone tab stays unattributed
    expect(await secondsByKey('k1')).toBe(120);
  });

  test('is a no-op for an empty map', async () => {
    await seedSessions([keyless({ tabId: 1 })]);
    expect(await repo.backfillKeylessSessions(new Map())).toBe(0);
  });
});

describe('prune + wipe', () => {
  test('pruneBefore keeps records exactly at the cutoff', async () => {
    await seedSessions([session({ start: T0, end: T0 + 60_000 })]);
    await seedStats([{ date: '2026-03-13', domain: 'a.com', seconds: 10, audioSeconds: 0 }]);
    await repo.pruneBefore('2026-03-13', T0, '2000-01');
    expect(await secondsByKey('k1')).toBe(60);
    expect(await repo.getStatsRange('2026-03-13', '2026-03-13')).toHaveLength(1);
  });

  test('pruneBefore removes old sessions and old daily stats', async () => {
    await seedSessions([session({ start: T0 - 100 * DAY, end: T0 - 100 * DAY + 60_000 }), session({})]);
    await seedStats([
      { date: '2026-01-01', domain: 'a.com', seconds: 10, audioSeconds: 0 },
      { date: '2026-06-11', domain: 'a.com', seconds: 20, audioSeconds: 0 },
    ]);
    await repo.pruneBefore('2026-03-13', T0 - 90 * DAY, '2000-01');
    expect(await secondsByKey('k1')).toBe(60);
    const stats = await repo.getStatsRange('2020-01-01', '2030-01-01');
    expect(stats.map((s) => s.date)).toEqual(['2026-06-11']);
  });

  test('wipeAll clears every store', async () => {
    await seedMonthly([{ month: '2026-01', domain: 'a.com', seconds: 100, audioSeconds: 0 }]);
    await seedSessions([session({})]);
    await repo.upsertTabMeta(tabMeta({}));
    await repo.wipeAll();
    expect(await repo.getAllSessions()).toEqual([]);
    expect(await repo.getAllTabMeta()).toEqual([]);
    expect(await repo.getAllMonthlyStats()).toEqual([]);
  });
});

describe('monthly rollup archive', () => {
  test('pruneBefore archives pruned daily rows into monthly totals, summed by month+domain', async () => {
    await seedStats([
      { date: '2026-01-05', domain: 'a.com', seconds: 100, audioSeconds: 10 },
      { date: '2026-01-20', domain: 'a.com', seconds: 50, audioSeconds: 0 },
      { date: '2026-02-02', domain: 'a.com', seconds: 30, audioSeconds: 0 },
      { date: '2026-01-06', domain: 'b.com', seconds: 25, audioSeconds: 0 },
      { date: '2026-06-11', domain: 'a.com', seconds: 999, audioSeconds: 0 }, // recent → survives
    ]);
    await repo.pruneBefore('2026-03-13', T0 - 90 * DAY, '2000-01');
    // Recent day stays raw.
    expect((await repo.getStatsRange('2020-01-01', '2030-01-01')).map((s) => s.date)).toEqual(['2026-06-11']);
    // Pruned days rolled up per (month, domain).
    const monthly = await repo.getAllMonthlyStats();
    expect(monthly).toContainEqual({ month: '2026-01', domain: 'a.com', seconds: 150, audioSeconds: 10 });
    expect(monthly).toContainEqual({ month: '2026-02', domain: 'a.com', seconds: 30, audioSeconds: 0 });
    expect(monthly).toContainEqual({ month: '2026-01', domain: 'b.com', seconds: 25, audioSeconds: 0 });
    expect(monthly).toHaveLength(3);
  });

  test('re-running pruneBefore does not double-count into the archive (idempotent)', async () => {
    await seedStats([{ date: '2026-01-05', domain: 'a.com', seconds: 100, audioSeconds: 0 }]);
    await repo.pruneBefore('2026-03-13', T0 - 90 * DAY, '2000-01');
    await repo.pruneBefore('2026-03-13', T0 - 90 * DAY, '2000-01'); // second run finds the daily row already gone
    const monthly = await repo.getAllMonthlyStats();
    expect(monthly).toEqual([{ month: '2026-01', domain: 'a.com', seconds: 100, audioSeconds: 0 }]);
  });

  test('successive prunes accumulate into the same month bucket', async () => {
    await seedStats([{ date: '2026-01-05', domain: 'a.com', seconds: 100, audioSeconds: 0 }]);
    await repo.pruneBefore('2026-01-10', T0, '2000-01'); // archives Jan 5
    await seedStats([{ date: '2026-01-09', domain: 'a.com', seconds: 40, audioSeconds: 0 }]);
    await repo.pruneBefore('2026-01-10', T0, '2000-01'); // archives Jan 9 into the existing Jan bucket
    expect(await repo.getAllMonthlyStats()).toEqual([
      { month: '2026-01', domain: 'a.com', seconds: 140, audioSeconds: 0 },
    ]);
  });

  test('pruneBefore drops monthly archive rows older than monthlyCutoff', async () => {
    await seedMonthly([
      { month: '2020-01', domain: 'ancient.com', seconds: 100, audioSeconds: 0 },
      { month: '2021-12', domain: 'ancient.com', seconds: 50, audioSeconds: 0 },
      { month: '2022-01', domain: 'recent.com', seconds: 30, audioSeconds: 0 },
    ]);
    await repo.pruneBefore('2026-03-13', T0 - 90 * DAY, '2022-01');
    expect(await repo.getAllMonthlyStats()).toEqual([
      { month: '2022-01', domain: 'recent.com', seconds: 30, audioSeconds: 0 },
    ]);
  });

  test('pruneBefore keeps a monthly archive row exactly at monthlyCutoff', async () => {
    await seedMonthly([{ month: '2022-01', domain: 'a.com', seconds: 30, audioSeconds: 0 }]);
    await repo.pruneBefore('2026-03-13', T0 - 90 * DAY, '2022-01');
    expect(await repo.getAllMonthlyStats()).toEqual([
      { month: '2022-01', domain: 'a.com', seconds: 30, audioSeconds: 0 },
    ]);
  });

  test('a freshly archived row older than monthlyCutoff is pruned in the same run', async () => {
    // The row is archived from dailyDomainStats and then immediately capped away
    // within the same transaction — this must not resurrect it.
    await seedStats([{ date: '2020-01-05', domain: 'a.com', seconds: 100, audioSeconds: 0 }]);
    await repo.pruneBefore('2026-03-13', T0 - 90 * DAY, '2022-01');
    expect(await repo.getAllMonthlyStats()).toEqual([]);
  });
});

describe('captured favicons', () => {
  const icon = (domain: string, dataUrl = 'data:image/png;base64,AAAA') => ({ domain, dataUrl, savedAt: T0 });

  test('are stored per domain, imports never replace a saved icon, and a wipe clears them', async () => {
    await repo.putFavicon(icon('a.com'));
    await repo.addMissingFavicons([icon('a.com', 'data:image/png;base64,BBBB'), icon('b.com')]);
    expect((await repo.getFavicon('a.com'))?.dataUrl).toBe('data:image/png;base64,AAAA');
    expect(Object.keys(await repo.getAllFavicons()).sort()).toEqual(['a.com', 'b.com']);
    await repo.wipeAll();
    expect(await repo.getAllFavicons()).toEqual({});
  });
});
