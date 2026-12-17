import { getDB } from './db';
import { monthOf } from '../monthly';
import type { StoredFavicon } from '../captured-favicons';
import type { DailyStat, MonthlyStat, Session, TabMeta } from '../types';

function mergeStat(existing: DailyStat | undefined, d: DailyStat): DailyStat {
  return existing
    ? {
        ...existing,
        seconds: existing.seconds + d.seconds,
        audioSeconds: existing.audioSeconds + d.audioSeconds,
      }
    : d;
}

/**
 * Persist sessions and their daily-stat deltas in a SINGLE transaction so the
 * two stores can never diverge if the worker dies mid-write.
 */
export async function commitSessions(sessions: Session[], deltas: DailyStat[]): Promise<void> {
  if (!sessions.length && !deltas.length) return;
  const db = await getDB();
  const tx = db.transaction(['sessions', 'dailyDomainStats'], 'readwrite');
  const sessionStore = tx.objectStore('sessions');
  const statStore = tx.objectStore('dailyDomainStats');
  for (const s of sessions) await sessionStore.add(s);
  for (const d of deltas) {
    await statStore.put(mergeStat(await statStore.get([d.date, d.domain]), d));
  }
  await tx.done;
}

/**
 * Merge daily stats by taking the MAX per (date, domain) rather than summing.
 * Used by the estimated CSV import: it seeds days you have no measured data for,
 * never inflates a day you already measured more of, and is idempotent (re-importing
 * the same file is a no-op).
 */
export async function applyDailyStatsMax(deltas: DailyStat[]): Promise<void> {
  if (!deltas.length) return;
  const db = await getDB();
  const tx = db.transaction('dailyDomainStats', 'readwrite');
  for (const d of deltas) {
    const existing = await tx.store.get([d.date, d.domain]);
    await tx.store.put(
      existing
        ? {
            ...existing,
            seconds: Math.max(existing.seconds, d.seconds),
            audioSeconds: Math.max(existing.audioSeconds, d.audioSeconds),
          }
        : d,
    );
  }
  await tx.done;
}

export async function getStatsRange(from: string, to: string): Promise<DailyStat[]> {
  const db = await getDB();
  return db.getAll('dailyDomainStats', IDBKeyRange.bound([from, ''], [to, '￿']));
}

export async function getAllDailyStats(): Promise<DailyStat[]> {
  return (await getDB()).getAll('dailyDomainStats');
}

/** Number of days with any stats. Jumps from one date to the next, so it reads one key per day. */
export async function countStatDays(): Promise<number> {
  let cursor = await (await getDB()).transaction('dailyDomainStats').store.openKeyCursor();
  let days = 0;
  while (cursor) {
    days++;
    cursor = await cursor.continue([cursor.key[0], '￿']);
  }
  return days;
}

/** Every archived monthly total (per-domain), oldest-first is not guaranteed. */
export async function getAllMonthlyStats(): Promise<MonthlyStat[]> {
  return (await getDB()).getAll('monthlyDomainStats');
}

export async function getAllSessions(): Promise<Session[]> {
  return (await getDB()).getAll('sessions');
}

/** Sessions that overlap `ts` (end strictly after it), via the `by-end` index. */
export async function getSessionsSince(ts: number): Promise<Session[]> {
  const db = await getDB();
  return db.getAllFromIndex('sessions', 'by-end', IDBKeyRange.lowerBound(ts, true));
}

export async function upsertTabMeta(meta: TabMeta): Promise<void> {
  await (await getDB()).put('tabMeta', meta);
}

export async function getTabMeta(tabId: number): Promise<TabMeta | undefined> {
  return (await getDB()).get('tabMeta', tabId);
}

export async function getAllTabMeta(): Promise<TabMeta[]> {
  return (await getDB()).getAll('tabMeta');
}

export async function removeTabMeta(tabId: number): Promise<void> {
  await (await getDB()).delete('tabMeta', tabId);
}

export async function replaceAllTabMeta(metas: TabMeta[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('tabMeta', 'readwrite');
  await tx.store.clear();
  for (const m of metas) await tx.store.put(m);
  await tx.done;
}

/**
 * Drop raw data older than the retention cutoff, archiving the pruned daily rows
 * into the monthly rollup first. Sessions before `cutoffTs` and daily stats before
 * `cutoffDate` are removed; each removed daily row is folded into monthlyDomainStats
 * by (month, domain). ALL of it runs in ONE transaction, so the archive-then-delete
 * is atomic AND idempotent: a re-run finds those daily rows already gone and can't
 * double-count them into the archive.
 *
 * The monthly archive itself is also capped by `monthlyCutoff` ('YYYY-MM') — unlike
 * sessions/dailyDomainStats it has no other retention, so left alone it would grow
 * forever with (months × distinct domains ever visited). This bounds the months
 * dimension the same way the 90-day window bounds the raw stores.
 *
 * INVARIANT for future readers: daily and monthly rows are DISJOINT by day, never by
 * month. The month containing the cutoff is split — its pruned days live in
 * monthlyDomainStats, its surviving days in dailyDomainStats — so a consumer that
 * wants a long-range total must add the two, and one that wants "this month" must
 * pick a single source. Summing a whole month from both stores double-counts nothing
 * today only because no caller does it; keep it that way.
 */
export async function pruneBefore(cutoffDate: string, cutoffTs: number, monthlyCutoff: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['sessions', 'dailyDomainStats', 'monthlyDomainStats'], 'readwrite');
  let cur = await tx.objectStore('sessions').index('by-start').openCursor(IDBKeyRange.upperBound(cutoffTs, true));
  while (cur) {
    await cur.delete();
    cur = await cur.continue();
  }
  const dailyStore = tx.objectStore('dailyDomainStats');
  // Accumulate the doomed daily rows into per-(month,domain) totals as we delete
  // them, then merge the totals into the archive within this same transaction.
  const archived = new Map<string, MonthlyStat>();
  let dcur = await dailyStore.openCursor(IDBKeyRange.upperBound([cutoffDate, ''], true));
  while (dcur) {
    const d = dcur.value;
    const month = monthOf(d.date);
    const key = `${month}|${d.domain}`;
    const acc = archived.get(key) ?? { month, domain: d.domain, seconds: 0, audioSeconds: 0 };
    acc.seconds += d.seconds;
    acc.audioSeconds += d.audioSeconds;
    archived.set(key, acc);
    await dcur.delete();
    dcur = await dcur.continue();
  }
  const monthlyStore = tx.objectStore('monthlyDomainStats');
  for (const acc of archived.values()) {
    const existing = await monthlyStore.get([acc.month, acc.domain]);
    await monthlyStore.put(
      existing
        ? { ...existing, seconds: existing.seconds + acc.seconds, audioSeconds: existing.audioSeconds + acc.audioSeconds }
        : acc,
    );
  }
  // Cap the archive itself — rows keyed [month, domain], so bounding the primary
  // key's first component drops everything older than the cutoff month directly,
  // no separate index needed (same pattern as the sessions cursor above).
  let mcur = await monthlyStore.openCursor(IDBKeyRange.upperBound([monthlyCutoff, ''], true));
  while (mcur) {
    await mcur.delete();
    mcur = await mcur.continue();
  }
  await tx.done;
}

/**
 * One-time migration: stamp pre-v2 sessions (no tabKey) with the stable key of the
 * still-open tab that owns their tabId. Only sessions whose tabId matches a CURRENT
 * tab are touched, so this is safe — after a browser restart, stale tabIds simply
 * don't match and those legacy sessions stay (correctly) unattributed. Returns the
 * number of sessions updated.
 */
export async function backfillKeylessSessions(tabIdToKey: Map<number, string>): Promise<number> {
  if (!tabIdToKey.size) return 0;
  const db = await getDB();
  // Read once (cheap getAll), compute the rows that need a key, then write them in
  // bounded chunks across separate transactions. A single cursor transaction over
  // a large history could hold the sessions store locked for many seconds on the
  // v1→v2 upgrade; chunking keeps each transaction short. `id` is the inline
  // keyPath, so put(value) updates the existing row in place (never inserts).
  const all = await db.getAll('sessions');
  const updates = all.flatMap((s) => {
    if (s.tabKey) return [];
    const key = tabIdToKey.get(s.tabId);
    return key ? [{ ...s, tabKey: key }] : [];
  });
  const BATCH = 1_000;
  let updated = 0;
  for (let i = 0; i < updates.length; i += BATCH) {
    const chunk = updates.slice(i, i + BATCH);
    const tx = db.transaction('sessions', 'readwrite');
    for (const s of chunk) await tx.store.put(s);
    await tx.done;
    updated += chunk.length;
  }
  return updated;
}

/**
 * Replace ALL stored data with a backup's contents in ONE transaction: clears the
 * three stores and writes the new rows together. If any write fails (quota, bad
 * record, IndexedDB error) the whole transaction aborts and IndexedDB rolls back
 * the clears too — so a failed restore can never leave the user wiped or
 * half-restored. The stores are empty post-clear, so daily stats are written as
 * absolute values (no merge).
 */
export async function restoreAll(
  sessions: Session[],
  stats: DailyStat[],
  tabMeta: TabMeta[],
  monthlyStats: MonthlyStat[] = [],
  favicons: StoredFavicon[] = [],
): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['sessions', 'dailyDomainStats', 'monthlyDomainStats', 'tabMeta', 'favicons'], 'readwrite');
  const sessionStore = tx.objectStore('sessions');
  const statStore = tx.objectStore('dailyDomainStats');
  const monthlyStore = tx.objectStore('monthlyDomainStats');
  const metaStore = tx.objectStore('tabMeta');
  const faviconStore = tx.objectStore('favicons');
  const writes = (async () => {
    await sessionStore.clear();
    await statStore.clear();
    await monthlyStore.clear();
    await metaStore.clear();
    await faviconStore.clear();
    for (const s of sessions) await sessionStore.add(s);
    for (const d of stats) await statStore.put(d);
    for (const m of monthlyStats) await monthlyStore.put(m);
    for (const m of tabMeta) await metaStore.put(m);
    for (const favicon of favicons) await faviconStore.put(favicon);
  })();
  // Await BOTH the writes and the transaction. A failing write auto-aborts the tx,
  // so tx.done ALSO rejects — Promise.all would surface one and leave the other as
  // an unhandled rejection (noisy in Firefox/test envs). allSettled handles both,
  // then we re-throw the write error (the root cause) over the tx AbortError.
  const [writeResult, txResult] = await Promise.allSettled([writes, tx.done]);
  if (writeResult.status === 'rejected') throw writeResult.reason;
  if (txResult.status === 'rejected') throw txResult.reason;
}

export interface StoredHistory {
  sessions: Session[];
  dailyStats: DailyStat[];
  monthlyStats: MonthlyStat[];
}

/**
 * Read the history, combine it with something, and write the result back in ONE
 * transaction (tabMeta is left alone). Reading outside the transaction let a heartbeat
 * write land between the read and the clear, and the merge then erased that live data.
 */
export async function mergeAll(combine: (local: StoredHistory) => StoredHistory): Promise<StoredHistory> {
  const db = await getDB();
  const tx = db.transaction(['sessions', 'dailyDomainStats', 'monthlyDomainStats'], 'readwrite');
  const sessionStore = tx.objectStore('sessions');
  const statStore = tx.objectStore('dailyDomainStats');
  const monthlyStore = tx.objectStore('monthlyDomainStats');
  const work = (async () => {
    const merged = combine({
      sessions: await sessionStore.getAll(),
      dailyStats: await statStore.getAll(),
      monthlyStats: await monthlyStore.getAll(),
    });
    await sessionStore.clear();
    await statStore.clear();
    await monthlyStore.clear();
    for (const s of merged.sessions) await sessionStore.add(s);
    for (const d of merged.dailyStats) await statStore.put(d);
    for (const m of merged.monthlyStats) await monthlyStore.put(m);
    return merged;
  })();
  const [workResult, txResult] = await Promise.allSettled([work, tx.done]);
  if (workResult.status === 'rejected') throw workResult.reason;
  if (txResult.status === 'rejected') throw txResult.reason;
  return workResult.value;
}

export async function wipeAll(): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['sessions', 'dailyDomainStats', 'monthlyDomainStats', 'tabMeta', 'favicons'], 'readwrite');
  await Promise.all([
    tx.objectStore('sessions').clear(),
    tx.objectStore('dailyDomainStats').clear(),
    tx.objectStore('monthlyDomainStats').clear(),
    tx.objectStore('tabMeta').clear(),
    tx.objectStore('favicons').clear(),
  ]);
  await tx.done;
}

export async function getFavicon(domain: string): Promise<StoredFavicon | undefined> {
  return (await getDB()).get('favicons', domain);
}

export async function putFavicon(favicon: StoredFavicon): Promise<void> {
  await (await getDB()).put('favicons', favicon);
}

/** Domain -> data URL for every stored icon. */
export async function getAllFavicons(): Promise<Record<string, string>> {
  const stored = await (await getDB()).getAll('favicons');
  return Object.fromEntries(stored.map(({ domain, dataUrl }) => [domain, dataUrl]));
}

/** Adds icons from an imported backup. An icon already stored on this device wins. */
export async function addMissingFavicons(favicons: StoredFavicon[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('favicons', 'readwrite');
  for (const favicon of favicons) {
    if (!(await tx.store.get(favicon.domain))) await tx.store.put(favicon);
  }
  await tx.done;
}
