import { addDays, dateKey, RETENTION_DAYS } from './time';
import { monthOf } from './monthly';
import { rollup } from './tracker/aggregate';
import type { DailyStat, MonthlyStat, Session, Settings } from './types';

// Merges an imported (decrypted) backup INTO the existing local data — the "sync"
// path, as opposed to restore's destructive replace. Pure and idempotent: importing
// the same file twice yields the same result.
//
// Strategy:
//  - sessions: union by event identity (tabKey+start+end+domain+audio). Distinct
//    sessions from another device are all kept; exact duplicates collapse.
//  - dailyDomainStats: RE-DERIVED from the merged session union (rollup) for every
//    session-covered (date, domain) — so recent history is the true combined total
//    and stays consistent with the per-domain detail. (date, domain) rows with no
//    backing session (legacy/edge) fall back to the max of the two sources.
//  - monthlyDomainStats: the archive has no event identity, so take the MAX per
//    (month, domain). Never inflates, idempotent; combining two devices' archives
//    keeps the larger month (a documented approximation for pruned data).
//  - tabMeta: NOT merged — it's this browser's live open-tab/stale state; importing
//    another device's open tabs would pollute it. Callers keep local tabMeta.

export interface MergeInput {
  sessions: Session[];
  dailyStats: DailyStat[];
  monthlyStats: MonthlyStat[];
}

export interface MergeResult {
  sessions: Session[];
  dailyStats: DailyStat[];
  monthlyStats: MonthlyStat[];
}

/** Identity of a session as an immutable event — duplicates share this key. */
export function sessionKey(s: Session): string {
  return `${s.tabKey}|${s.start}|${s.end}|${s.domain}|${s.audio ? 1 : 0}`;
}

export function mergeSessions(local: Session[], incoming: Session[]): Session[] {
  const byKey = new Map<string, Session>();
  for (const s of local) byKey.set(sessionKey(s), s);
  for (const s of incoming) {
    const k = sessionKey(s);
    if (!byKey.has(k)) byKey.set(k, s);
  }
  // Drop the IndexedDB autoincrement primary key: `local` and another device's
  // `incoming` both number their sessions from 1, so the union holds distinct
  // sessions that share an `id`. restoreAll re-adds these with add(), which throws
  // ConstraintError on a duplicate key and aborts the entire merge — making
  // cross-device sync fail by construction. The key is a local surrogate with no
  // cross-device meaning, so strip it and let IndexedDB assign fresh ids on add.
  return [...byKey.values()].map((s) => {
    const { id: _id, ...row } = s as Session & { id?: number };
    return row as Session;
  });
}

/** Max per (month, domain) across both archives. */
export function maxMonthly(local: MonthlyStat[], incoming: MonthlyStat[]): MonthlyStat[] {
  const map = new Map<string, MonthlyStat>();
  for (const m of [...local, ...incoming]) {
    const k = `${m.month}|${m.domain}`;
    const cur = map.get(k);
    if (!cur) map.set(k, { ...m });
    else {
      cur.seconds = Math.max(cur.seconds, m.seconds);
      cur.audioSeconds = Math.max(cur.audioSeconds, m.audioSeconds);
    }
  }
  return [...map.values()];
}

/**
 * Daily merged: start from the rollup of the merged sessions, then take the MAX
 * against every stored daily row (local + incoming). A stored value can legitimately
 * exceed what the surviving sessions justify — a CSV import writes daily estimates
 * with no backing session (applyDailyStatsMax), and retention prunes a boundary
 * day's morning sessions while keeping its full daily row. Treating the session
 * rollup as authoritative would silently drop those. Max never inflates real
 * combined totals (the rollup already unions both devices' sessions) and stays
 * idempotent.
 */
export function mergeDaily(local: DailyStat[], incoming: DailyStat[], mergedSessions: Session[]): DailyStat[] {
  const key = (d: DailyStat) => `${d.date}|${d.domain}`;
  const out = new Map<string, DailyStat>();
  for (const d of rollup(mergedSessions)) out.set(key(d), { ...d });
  for (const d of [...local, ...incoming]) {
    const k = key(d);
    const cur = out.get(k);
    if (!cur) out.set(k, { ...d });
    else {
      cur.seconds = Math.max(cur.seconds, d.seconds);
      cur.audioSeconds = Math.max(cur.audioSeconds, d.audioSeconds);
    }
  }
  return [...out.values()];
}

/** Adds past-retention daily rows to the monthly archive, as pruning would. */
function foldIntoMonthly(monthly: MonthlyStat[], oldDaily: DailyStat[]): MonthlyStat[] {
  const map = new Map<string, MonthlyStat>(monthly.map((m) => [`${m.month}|${m.domain}`, { ...m }]));
  for (const d of oldDaily) {
    const month = monthOf(d.date);
    const key = `${month}|${d.domain}`;
    const cur = map.get(key) ?? { month, domain: d.domain, seconds: 0, audioSeconds: 0 };
    cur.seconds += d.seconds;
    cur.audioSeconds += d.audioSeconds;
    map.set(key, cur);
  }
  return [...map.values()];
}

/**
 * Merge an imported backup's data into the local data (tabMeta handled by caller).
 * Incoming sessions and daily rows older than the retention window are not kept raw.
 * The daily rows are folded into the monthly archive instead, and monthly rows merge
 * by max, so days the local archive already holds are not counted twice.
 */
export function mergeBackup(local: MergeInput, incoming: MergeInput, now = Date.now()): MergeResult {
  const cutoffTs = now - RETENTION_DAYS * 86_400_000;
  const cutoffDate = addDays(dateKey(now), -RETENTION_DAYS);
  const recent: MergeInput = {
    sessions: incoming.sessions.filter((s) => s.start >= cutoffTs),
    dailyStats: incoming.dailyStats.filter((d) => d.date >= cutoffDate),
    monthlyStats: foldIntoMonthly(
      incoming.monthlyStats,
      incoming.dailyStats.filter((d) => d.date < cutoffDate),
    ),
  };
  const sessions = mergeSessions(local.sessions, recent.sessions);
  return {
    sessions,
    dailyStats: mergeDaily(local.dailyStats, recent.dailyStats, sessions),
    monthlyStats: maxMonthly(local.monthlyStats, recent.monthlyStats),
  };
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * Union the map-like settings from an imported backup into the local ones, LOCAL
 * winning on key conflicts (never silently override this device's choices) while
 * adopting the other device's extra classifications. Scalar prefs (theme,
 * language, focusTarget, …) are left untouched. The result is re-sanitized by
 * saveSettings, so untyped imported values are safe here.
 */
export function mergeSettingsMaps(local: Settings, incoming: unknown): Record<string, unknown> {
  const inc = obj(incoming);
  // Union custom categories, local winning on a name clash (case-insensitive), so a
  // restore adopts the other device's extra categories without clobbering ours.
  const catsIn = Array.isArray(inc.customCategories) ? (inc.customCategories as Array<{ name?: unknown }>) : [];
  const catSeen = new Set(local.customCategories.map((c) => c.name.toLowerCase()));
  const mergedCats = [...local.customCategories];
  for (const c of catsIn) {
    if (c && typeof c.name === 'string' && !catSeen.has(c.name.toLowerCase())) {
      catSeen.add(c.name.toLowerCase());
      mergedCats.push(c as { name: string; color: never; productivity: never });
    }
  }
  return {
    customCategories: mergedCats,
    categoryOverrides: { ...obj(inc.categoryOverrides), ...local.categoryOverrides },
    categoryBudgets: { ...obj(inc.categoryBudgets), ...local.categoryBudgets },
  };
}
