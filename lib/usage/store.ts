import { browser } from 'wxt/browser';
import type { UsageEvent } from './events';

// The anonymous id and the unsent events. Kept apart from Settings on purpose: settings
// go into backups, and a restored backup must not copy someone else's anonymous id.

export const USAGE_STORAGE_KEY = 'usage';
export const MAX_QUEUED_EVENTS = 500;

export interface UsageState {
  anon: string;
  queue: UsageEvent[];
  lastSentAt: number;
  lastSnapshotDay: string;
}

export function createAnonId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function defaultState(): UsageState {
  return { anon: '', queue: [], lastSentAt: 0, lastSnapshotDay: '' };
}

function coerce(raw: unknown): UsageState {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const stored = raw as Partial<UsageState>;
  return {
    anon: typeof stored.anon === 'string' ? stored.anon : '',
    queue: Array.isArray(stored.queue) ? stored.queue.slice(-MAX_QUEUED_EVENTS) : [],
    lastSentAt: Number.isFinite(stored.lastSentAt) ? (stored.lastSentAt as number) : 0,
    lastSnapshotDay: typeof stored.lastSnapshotDay === 'string' ? stored.lastSnapshotDay : '',
  };
}

export async function getUsageState(): Promise<UsageState> {
  const { [USAGE_STORAGE_KEY]: stored } = await browser.storage.local.get(USAGE_STORAGE_KEY);
  return coerce(stored);
}

/** Read, change and write under one lock so two pages cannot overwrite each other. */
export function updateUsageState(change: (state: UsageState) => Partial<UsageState>): Promise<UsageState> {
  const write = async () => {
    const current = await getUsageState();
    const next = coerce({ ...current, ...change(current) });
    await browser.storage.local.set({ [USAGE_STORAGE_KEY]: next });
    return next;
  };
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks ? locks.request('tabstyr-usage', write) : write();
}

/** The anonymous id is created with the first queued events. */
export function enqueueUsageEvents(events: UsageEvent[]): Promise<UsageState> {
  return updateUsageState((state) => ({ anon: state.anon || createAnonId(), queue: [...state.queue, ...events].slice(-MAX_QUEUED_EVENTS) }));
}
