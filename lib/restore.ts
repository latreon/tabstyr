import * as repo from './db/repo';
import { SCHEMA_VERSION } from './export';
import { mergeSessions } from './merge';
import { DEFAULT_SETTINGS, getSettings, saveSettings, updateSettings } from './settings';
import { domainOf, isWebDomain, pageOf } from './domain';
import { MAX_MONTHLY_RETENTION_MONTHS, monthKeyBefore } from './monthly';
import { isCalendarDate } from './time';
import type { DailyStat, MonthlyStat, Session, Settings, Stash, TabMeta } from './types';

export interface ParsedBackup {
  dailyStats: DailyStat[];
  monthlyStats: MonthlyStat[];
  sessions: Session[];
  tabMeta: TabMeta[];
  stashes?: Stash[];
  settings?: Record<string, unknown>;
  exportedAt?: string;
}

// Hard caps on imported record counts — a legitimate 90-day backup is far below
// these; the limits stop a crafted file from exhausting memory / IndexedDB and
// dying mid-restore (which wipes existing data first).
const MAX_STATS = 200_000;
// The archive holds one row per (month, domain). Even years of heavy history stay
// well under this; the cap only bounds a crafted file.
const MAX_MONTHLY = 200_000;
const MAX_SESSIONS = 1_000_000;
const MAX_TABMETA = 20_000;
const MAX_STASHES = 10_000;
const MAX_STASH_TABS = 20_000;
const MAX_SETTINGS_KEYS = 1_000;
const RECORD_KEYS = ['dailyStats', 'monthlyStats', 'sessions', 'tabMeta'] as const;

// Reject an oversized file before reading/parsing it — a multi-hundred-MB JSON
// would freeze the main thread in JSON.parse() long before the per-record caps
// above could apply. A real 90-day backup is a few MB at most; 64 MB is a
// generous ceiling that still bounds memory/parse cost.
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;

// Value sanity bounds. Imported data is untrusted: impossible values (negative
// durations, end<start, audio>total, far-future timestamps) would silently
// corrupt dashboard math, so drop any record that violates them.
const MONTH_RE = /^\d{4}-\d{2}$/;
const MAX_TS = 4_102_444_800_000; // ~year 2100 (ms) — anything beyond is bogus
const MAX_DURATION_MS = 24 * 60 * 60_000; // a single session can't exceed a day
const MAX_DAY_SECONDS = 90_000; // per-domain per-day ceiling (>24h headroom)
const MAX_MONTH_SECONDS = 31 * MAX_DAY_SECONDS; // per-domain per-month ceiling
const MAX_URL_LEN = 4_096;
const MAX_TITLE_LEN = 2_048;
const MAX_KEY_LEN = 256;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isBoundedStr = (v: unknown, max: number): v is string => isStr(v) && v.length <= max;
const isTs = (v: unknown): v is number => isNum(v) && v > 0 && v < MAX_TS;
const isDateKey = (v: unknown): v is string => isBoundedStr(v, 10) && isCalendarDate(v);
const isMonthKey = (v: unknown): v is string => {
  if (!isBoundedStr(v, 7) || !MONTH_RE.test(v)) return false;
  const [y, m] = v.split('-').map(Number) as [number, number];
  return y >= 1 && m >= 1 && m <= 12;
};

function isStat(v: unknown): v is DailyStat {
  const o = v as DailyStat;
  return (
    !!o &&
    isDateKey(o.date) &&
    isBoundedStr(o.domain, MAX_KEY_LEN) && isWebDomain(o.domain) &&
    isNum(o.seconds) && o.seconds >= 0 && o.seconds <= MAX_DAY_SECONDS &&
    isNum(o.audioSeconds) && o.audioSeconds >= 0 && o.audioSeconds <= o.seconds
  );
}
function isMonthlyStat(v: unknown): v is MonthlyStat {
  const o = v as MonthlyStat;
  return (
    !!o &&
    isMonthKey(o.month) &&
    isBoundedStr(o.domain, MAX_KEY_LEN) && isWebDomain(o.domain) &&
    isNum(o.seconds) && o.seconds >= 0 && o.seconds <= MAX_MONTH_SECONDS &&
    isNum(o.audioSeconds) && o.audioSeconds >= 0 && o.audioSeconds <= o.seconds
  );
}
function isSession(v: unknown): v is Session {
  const o = v as Session;
  return (
    !!o &&
    isBoundedStr(o.domain, MAX_KEY_LEN) && isWebDomain(o.domain) &&
    isBoundedStr(o.url, MAX_URL_LEN) &&
    isTs(o.start) && isTs(o.end) && o.start < o.end && o.end - o.start <= MAX_DURATION_MS &&
    typeof o.audio === 'boolean' &&
    // tabKey is the per-tab attribution id. Legacy files may omit it (normalized
    // to '' below); reject any non-string value so a hostile null/number can't
    // reach the IndexedDB by-key index.
    (o.tabKey === undefined || isBoundedStr(o.tabKey, MAX_KEY_LEN))
  );
}
function isMeta(v: unknown): v is TabMeta {
  const o = v as TabMeta;
  return (
    !!o && isNum(o.tabId) && Number.isSafeInteger(o.tabId) && o.tabId >= 0 &&
    isBoundedStr(o.key, MAX_KEY_LEN) &&
    // Only real web URLs — a crafted file:// / chrome:// / javascript: value must
    // not be stored (it would leak into the next export and could be fed to a
    // navigation builder). touchTab only ever stores http(s) URLs, so this is
    // exactly the legitimate shape.
    isBoundedStr(o.url, MAX_URL_LEN) && /^https?:\/\//i.test(o.url) &&
    isBoundedStr(o.title, MAX_TITLE_LEN) && isTs(o.lastActiveAt) && isTs(o.createdAt) &&
    (o.snoozedUntil === undefined || isTs(o.snoozedUntil))
  );
}
function isStash(v: unknown): v is Stash {
  const o = v as Stash;
  return (
    !!o && isBoundedStr(o.id, MAX_KEY_LEN) && isBoundedStr(o.name, MAX_TITLE_LEN) && isTs(o.savedAt) &&
    Array.isArray(o.tabs) &&
    o.tabs.every((tab) => !!tab && isBoundedStr(tab.url, MAX_URL_LEN) && /^https?:\/\//i.test(tab.url) && isBoundedStr(tab.title, MAX_TITLE_LEN) && isBoundedStr(tab.domain, MAX_KEY_LEN))
  );
}
// Accept only a plausible ISO-ish timestamp string that parses to a real date.
function isExportedAt(v: unknown): v is string {
  if (!isStr(v) || v.length > 40) return false;
  const t = Date.parse(v);
  return Number.isFinite(t);
}
// Reject a settings object with an absurd key count before coerce() iterates it.
function safeSettings(v: unknown): Record<string, unknown> | undefined {
  if (!v || typeof v !== 'object') return undefined;
  return Object.keys(v as object).length <= MAX_SETTINGS_KEYS ? (v as Record<string, unknown>) : undefined;
}

/**
 * Validate and parse a (decrypted) backup JSON string. Untrusted input — every
 * record is filtered to a well-formed shape, malformed rows are dropped.
 */
export function parseBackup(text: string): ParsedBackup {
  // Defense in depth — the UI rejects by file.size first, but a decrypted payload
  // arrives here as a raw string. Bound it before JSON.parse() touches it.
  if (text.length > MAX_BACKUP_BYTES) throw new Error('Backup file is too large.');
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('Not a valid JSON file.');
  }
  if (!o || o.app !== 'tabstyr') throw new Error('Not a TabStyr backup file.');
  // Forward-compat guard: a file stamped with a newer schema than this build
  // understands may have a different shape — silently importing it would drop or
  // mangle records. Refuse with a clear message. (Missing/legacy versions, ≤ the
  // supported version, fall through to the tolerant per-record validators below.)
  const fileVersion = o.schemaVersion;
  // A string version ("99") would slip past the numeric comparison below.
  if (fileVersion !== undefined && typeof fileVersion !== 'number') throw new Error('Not a TabStyr backup file.');
  if (fileVersion !== undefined && fileVersion > SCHEMA_VERSION) {
    throw new Error('This backup was made by a newer version of TabStyr. Please update first.');
  }
  // A file with none of the record lists would restore as an empty history and wipe
  // the existing data.
  if (!RECORD_KEYS.some((key) => Array.isArray(o[key]))) throw new Error('Not a TabStyr backup file.');
  const now = Date.now();
  const oldestMonth = monthKeyBefore(now, MAX_MONTHLY_RETENTION_MONTHS);
  const currentMonth = monthKeyBefore(now, 0);
  return {
    dailyStats: Array.isArray(o.dailyStats)
      ? o.dailyStats.filter(isStat).slice(0, MAX_STATS).map(({ date, domain, seconds, audioSeconds }) => ({ date, domain, seconds, audioSeconds }))
      : [],
    // Absent in v2 (and earlier) backups — defaults to [] so they restore cleanly.
    // Months outside the archive window are dropped: the next prune would delete the
    // old ones anyway, and a future month would never age out.
    monthlyStats: Array.isArray(o.monthlyStats)
      ? o.monthlyStats
          .filter(isMonthlyStat)
          .filter((m) => m.month >= oldestMonth && m.month <= currentMonth)
          .slice(0, MAX_MONTHLY)
          .map(({ month, domain, seconds, audioSeconds }) => ({ month, domain, seconds, audioSeconds }))
      : [],
    // Re-normalize urls on import: a backup from an older build may carry raw
    // query/fragment values — strip them so restored data also holds no tokens.
    // Re-derive `domain` from the (normalized) url rather than trusting the stored
    // field: isSession validates url and domain independently, so a crafted file
    // could pair domain:"wikipedia.org" with url:"https://attacker.example" and
    // mis-attribute time to a spoofed domain that round-trips into the next export.
    // Bind them, then drop any row whose url isn't a real web page.
    sessions: Array.isArray(o.sessions)
      ? o.sessions
          .filter(isSession)
          .slice(0, MAX_SESSIONS)
          .map((s) => {
            const url = pageOf(s.url);
            // Drop `id`, the IndexedDB autoincrement surrogate. It is a purely
            // local key with no meaning in a backup, and restoreAll writes rows
            // with add(), which HONOURS an inline id and advances the store's key
            // generator to it. A file carrying id: 2^53 therefore restored fine and
            // then made every future add() fail with ConstraintError forever — all
            // tracking silently dead until a wipe. Let IndexedDB assign fresh ids.
            // (mergeSessions strips it for the same reason.)
            return { tabId: s.tabId, url, domain: domainOf(url), start: s.start, end: s.end, audio: s.audio, tabKey: s.tabKey ?? '' };
          })
          .filter((s) => isWebDomain(s.domain))
      : [],
    tabMeta: Array.isArray(o.tabMeta)
      ? o.tabMeta.filter(isMeta).slice(0, MAX_TABMETA).map((m) => ({ tabId: m.tabId, key: m.key, url: pageOf(m.url), title: m.title, lastActiveAt: m.lastActiveAt, createdAt: m.createdAt, ...(m.snoozedUntil === undefined ? {} : { snoozedUntil: m.snoozedUntil }) }))
      : [],
    stashes: Array.isArray(o.stashes)
      ? o.stashes.filter(isStash).slice(0, MAX_STASHES).map(({ id, name, savedAt, tabs }) => ({
          id,
          name,
          savedAt,
          tabs: tabs.slice(0, MAX_STASH_TABS).map(({ url, title, domain }) => ({ url, title, domain })),
        }))
      : undefined,
    settings: safeSettings(o.settings),
    exportedAt: isExportedAt(o.exportedAt) ? o.exportedAt : undefined,
  };
}

export interface RestoreResult {
  dailyStats: number;
  monthlyStats: number;
  sessions: number;
  tabMeta: number;
}

/**
 * Replace all stored data with the backup's contents. Destructive — the caller
 * must confirm with the user first. Settings are re-saved (and re-sanitized) so
 * a hostile file can't inject invalid settings.
 */
export async function restoreBackup(parsed: ParsedBackup): Promise<RestoreResult> {
  // Strip any reactive (Vue) proxy: IndexedDB's structured clone cannot clone a
  // Proxy, and callers often hold `parsed` in a ref. A JSON round-trip yields
  // plain, structured-cloneable objects (all fields are JSON-serializable).
  const data: ParsedBackup = JSON.parse(JSON.stringify(parsed));
  // Clear + write all three stores in a SINGLE transaction: a failure aborts the
  // whole restore and rolls back the clears, so existing history is never lost to
  // a half-completed import (see repo.restoreAll).
  // Settings cannot share an IndexedDB transaction with the data stores. Validate
  // and persist them first, before the destructive data commit, so a settings write
  // failure leaves existing history untouched. If the data transaction then fails,
  // restore the prior settings best-effort before surfacing the error.
  const previousSettings = data.settings ? await getSettings() : undefined;
  // Replace, not merge: keys missing from the backup return to their defaults. This
  // browser's onboarding state stays.
  if (data.settings) {
    await updateSettings((current) => ({ ...DEFAULT_SETTINGS, ...(data.settings as Partial<Settings>), onboarded: current.onboarded }));
  }
  // A hand-edited or combined file can list the same session twice.
  const sessions = mergeSessions([], data.sessions);
  try {
    await repo.restoreAll(sessions, data.dailyStats, data.tabMeta, data.monthlyStats, data.stashes);
  } catch (error) {
    if (previousSettings) await saveSettings(previousSettings);
    throw error;
  }
  return {
    dailyStats: new Set(data.dailyStats.map((d) => `${d.date}|${d.domain}`)).size,
    monthlyStats: new Set(data.monthlyStats.map((m) => `${m.month}|${m.domain}`)).size,
    sessions: sessions.length,
    tabMeta: data.tabMeta.length,
  };
}
