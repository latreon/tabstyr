import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { DailyStat, MonthlyStat, Session, TabMeta } from '../types';
import type { StoredFavicon } from '../captured-favicons';

interface TabTimeDB extends DBSchema {
  sessions: {
    key: number;
    value: Session & { id?: number };
    // `by-start` drives the 90-day window read and the prune cursor. `by-tab` and
    // `by-key` currently have no reader: per-tab totals are derived from
    // dailyDomainStats instead (key-independent, so they survive a restart), and
    // `tabKey` itself is still needed as the cross-device session identity in
    // lib/merge. The indexes are kept because dropping one requires a schema
    // version bump and upgrade path, which buys nothing here.
    indexes: { 'by-start': number; 'by-end': number; 'by-tab': number; 'by-key': string };
  };
  dailyDomainStats: { key: [string, string]; value: DailyStat };
  // Long-range archive: per-domain monthly totals for days pruned out of the raw
  // 90-day window (see repo.pruneBefore). Keyed by [month, domain].
  monthlyDomainStats: { key: [string, string]; value: MonthlyStat };
  tabMeta: { key: number; value: TabMeta };
  // Site icons captured from the user's own tabs, keyed by tracked domain.
  favicons: { key: string; value: StoredFavicon };
}

const DB_NAME = 'tab-time';
const DB_VERSION = 5;

let dbPromise: Promise<IDBPDatabase<TabTimeDB>> | null = null;

function blocking(): void {
  // A newer version wants to open elsewhere (popup vs worker): release our hold.
  void dbPromise?.then((db) => db.close());
  dbPromise = null;
}

// The connection died outside our control — the browser closed it (user cleared
// site data, storage pressure, corruption). Without this the cached promise kept
// handing out a dead connection and every later read/write threw for the lifetime
// of the page/worker. Dropping the cache lets the next getDB() reopen.
function terminated(): void {
  dbPromise = null;
}

function openAt(version: number | undefined): Promise<IDBPDatabase<TabTimeDB>> {
  return openDB<TabTimeDB>(DB_NAME, version, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        const sessions = db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
        sessions.createIndex('by-start', 'start');
        sessions.createIndex('by-end', 'end');
        sessions.createIndex('by-tab', 'tabId');
        db.createObjectStore('dailyDomainStats', { keyPath: ['date', 'domain'] });
        db.createObjectStore('tabMeta', { keyPath: 'tabId' });
      }
      if (oldVersion < 2) {
        // Stable per-tab attribution key. Pre-v2 sessions have no tabKey until the
        // one-time background migration backfills them (see backfillKeylessSessions).
        tx.objectStore('sessions').createIndex('by-key', 'tabKey');
      }
      if (oldVersion < 3) {
        // Monthly rollup archive. Created empty: existing raw days are archived
        // lazily as they age past the retention window in pruneBefore — never
        // pre-filled here (that would duplicate still-live daily rows).
        db.createObjectStore('monthlyDomainStats', { keyPath: ['month', 'domain'] });
      }
      if (oldVersion >= 1 && oldVersion < 4) {
        tx.objectStore('sessions').createIndex('by-end', 'end');
      }
      if (oldVersion < 5) {
        db.createObjectStore('favicons', { keyPath: 'domain' });
      }
    },
    blocking,
    terminated,
  });
}

export function getDB(): Promise<IDBPDatabase<TabTimeDB>> {
  dbPromise ??= openAt(DB_VERSION).catch((e: unknown) => {
    // A stale, not-yet-evicted context (e.g. the previous build) may have opened a
    // newer version first. Don't crash — attach to whatever version now exists.
    if (e instanceof DOMException && e.name === 'VersionError') {
      // Reset on failure too, or one rejected fallback would stay cached forever.
      dbPromise = openAt(undefined).catch((fallbackError: unknown) => {
        dbPromise = null;
        throw fallbackError;
      });
      return dbPromise;
    }
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

/** Test hook: drop the cached connection so each test gets a fresh DB. */
export function resetDBConnection(): void {
  dbPromise = null;
}
