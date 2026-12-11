import { browser } from 'wxt/browser';
import type { UsageEvent } from './events';

// Consent, the anonymous id and the unsent events. Kept apart from Settings on purpose:
// settings go into backups, and restoring one must not turn stats on for someone else.

export const USAGE_STORAGE_KEY = 'usage';
export const MAX_QUEUED_EVENTS = 500;

export interface UsageState {
  enabled: boolean;
  anon: string;
  queue: UsageEvent[];
  lastSentAt: number;
  lastSnapshotDay: string;
  decidedAt: number;
}

export const UNDECIDED_AT = 0;

export function createAnonId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function defaultState(): UsageState {
  return { enabled: false, anon: '', queue: [], lastSentAt: 0, lastSnapshotDay: '', decidedAt: UNDECIDED_AT };
}

function coerce(raw: unknown): UsageState {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const stored = raw as Partial<UsageState>;
  return {
    enabled: stored.enabled === true,
    anon: typeof stored.anon === 'string' ? stored.anon : '',
    queue: Array.isArray(stored.queue) ? stored.queue.slice(-MAX_QUEUED_EVENTS) : [],
    lastSentAt: Number.isFinite(stored.lastSentAt) ? (stored.lastSentAt as number) : 0,
    lastSnapshotDay: typeof stored.lastSnapshotDay === 'string' ? stored.lastSnapshotDay : '',
    decidedAt: Number.isFinite(stored.decidedAt) ? (stored.decidedAt as number) : UNDECIDED_AT,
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

/** Turning on creates the anonymous id. Turning off deletes the id and anything unsent. */
export function setUsageConsent(isEnabled: boolean): Promise<UsageState> {
  return updateUsageState((state) =>
    isEnabled
      ? { enabled: true, anon: state.anon || createAnonId(), decidedAt: Date.now() }
      : { enabled: false, anon: '', queue: [], lastSnapshotDay: '', decidedAt: Date.now() },
  );
}

export function resetUsageId(): Promise<UsageState> {
  return updateUsageState((state) => (state.enabled ? { anon: createAnonId(), queue: [] } : {}));
}

export function enqueueUsageEvents(events: UsageEvent[]): Promise<UsageState> {
  return updateUsageState((state) => (state.enabled ? { queue: [...state.queue, ...events].slice(-MAX_QUEUED_EVENTS) } : {}));
}
